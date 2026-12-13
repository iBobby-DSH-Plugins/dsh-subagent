import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { sourceRuntime } from './source-runtime.mjs';
const source = process.env.DSH_TEST_SOURCE_ROOT;

test('target runtime creates and cold-resumes sessions with profile routing enabled', { skip: !source, timeout: 20000 }, async () => {
  const runtime = sourceRuntime(source);
  const { Context } = await runtime.load('@deepseek-ai/cordis');
  const prerequisites = [];
  for (const name of ['@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-session-store', '@deepseek-ai/dsh-session-data-persisted', '@deepseek-ai/dsh-session-projection',
    '@deepseek-ai/dsh-system-prompt', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-agent']) {
    prerequisites.push((await runtime.load(name)).default);
  }
  const NativeRegistry = await runtime.load('@deepseek-ai/dsh-tool-registry-native');
  const { default: AgentLoop } = await runtime.load('@deepseek-ai/dsh-agent-loop');
  const Persistence = await runtime.load('@deepseek-ai/dsh-session-persistence-jsonl');
  const { default: Subagents } = await runtime.load('@deepseek-ai/dsh-subagent');
  const Spawn = await runtime.load('@deepseek-ai/dsh-subagent-spawn-in-process');
  const Control = await runtime.load('@deepseek-ai/dsh-tool-subagent-control');
  const NativeTool = await runtime.load('@deepseek-ai/dsh-tool-subagent');
  const { default: Storage } = await runtime.load('@deepseek-ai/dsh-storage');
  const Json = await runtime.load('@deepseek-ai/dsh-storage-json');
  const Domain = await runtime.load('@deepseek-ai/dsh-storage-domain');
  const { TestSessionQuery } = await runtime.file('packages/subagent/subagent/tests/test-session-query.ts');
  const { mountWorkingDirectoryFixture } = await runtime.file('packages/subagent/subagent/tests/working-directory-fixture.ts');
  const { MockAdapter, textResponse } = await runtime.file('packages/core/agent-loop/tests/mock-adapter.ts');
  const { defineTool } = await runtime.load('@deepseek-ai/dsh-tools');
  const { executeModelToolFixture } = await runtime.load('@deepseek-ai/dsh-tool-testkit');
  const plugin = await import('../lib/index.js');
  const { RETENTION_MS } = await import('../lib/policy-store.js');
  const base = fileURLToPath(new URL('../.agent-work/tmp/profile-retention/', import.meta.url));
  mkdirSync(base, { recursive: true });
  const home = mkdtempSync(join(base, 'continuation-'));
  mkdirSync(join(home, 'agents'));
  const file = join(home, 'agents', 'reader.toml');
  const config = 'provider="mock"\nmodel="child-model"\nreasoning_effort="high"\ndescription="Original reader"\ndeveloper_instruction="Retained read-only persona"\ntool_whitelist=["read"]\n';
  writeFileSync(file, config);
  const oldHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  const ctx = new Context();
  const errors = [];
  ctx.on('agent/error', ({ error }) => { errors.push(error.stack ?? String(error)); });
  let installed;
  try {
    for (const service of prerequisites) await ctx.plugin(service);
    await ctx.plugin(NativeRegistry);
    await mountWorkingDirectoryFixture(ctx);
    await ctx.plugin(Persistence, { root: join(home, 'sessions') });
    await ctx.plugin(AgentLoop, {});
    await ctx.plugin(TestSessionQuery);
    await ctx.plugin(Storage);
    await ctx.plugin(Json, { root: join(home, 'storage') });
    await ctx.plugin(Domain, { backend: 'json' });
    await ctx.plugin(Subagents);
    await ctx.plugin(Spawn, { providerName: 'spawn' });
    await ctx.plugin(Control);
    await ctx.plugin(NativeTool, { provider: 'spawn', modelSelection: true, modelDiscovery: true });
    for (const name of ['read', 'write']) ctx.tools.register(defineTool({ name, description: name, parameters: {},
      output: { schema: { type: 'string' }, render: (_, text) => [{ type: 'text', text }] }, execute: async () => name }));
    const adapter = new MockAdapter(Array.from({ length: 30 }, () => textResponse('done')), {
      efforts: [{ id: 'high', name: 'High' }], defaultEffort: 'high',
    });
    ctx.llm.registerAdapter(['mock'], adapter);
    const observations=[];
    const record = (operation, result) => {observations.push({operation,...result});console.log(JSON.stringify({ operation, ...result }));};
    const check = async (operation, run) => { try { await run(); record(operation, {ok:true}); } catch(error) { record(operation, {ok:false,error:String(error),cause:String(error.cause)}); } };
    const savedId = randomUUID();
    const saved = await ctx.agents.create({sessionId:savedId, meta:{cwd:home}, agentOptions:{provider:'mock',model:'parent-model'}});
    record('create-without-plugin', {ok:true});
    const { spawnProfiled } = await import('../lib/profile-runtime.js');
    const { memoryPolicies } = await import('./policy-fixture.mjs');
    await check('spawnProfiled-direct-actual-native-runtime', async()=>{
      const value = await spawnProfiled({ctx, agent:saved.agent,args:{profile:'reader',prompt:'Read only'},read:()=>({name:'reader',provider:'mock',model:'child-model',reasoning_effort:'high'}),store:memoryPolicies().store,signal:new AbortController().signal});
      await saved.agent.whenIdle();
    });
    saved.agent.session.append('turn/start',{turn:1});
    saved.agent.session.append('turn/end',{turn:1,reason:{kind:'completed'}});
    await saved.dispose();
    await check('resume-without-plugin', async()=>{ const value=await ctx.agents.resume({resumeSessionId:savedId}); await value.dispose(); });
    installed=ctx.plugin(plugin); await installed;
    await check('create-with-plugin', async()=>{const value=await ctx.agents.create({sessionId:randomUUID(),meta:{cwd:home}});await value.dispose();});
    await check('resume-with-plugin', async()=>{const value=await ctx.agents.resume({resumeSessionId:savedId});await value.dispose();});
    await installed.dispose(); installed=undefined;
    await check('resume-after-plugin-unload', async()=>{const value=await ctx.agents.resume({resumeSessionId:savedId});await value.dispose();});
    assert.deepEqual(observations.map(x=>x.ok), [true,true,true,true,true,true]);
  } finally {
    await installed?.dispose();
    await ctx.fiber.dispose();
    runtime.dispose();
    if (oldHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = oldHome;
  }
});
