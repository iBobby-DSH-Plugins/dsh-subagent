import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { sourceRuntime } from './source-runtime.mjs';
const source = process.env.DSH_TEST_SOURCE_ROOT;

test('native activation and sendMessage restore retained policy after Profile removal; expiry deletes only plugin data', { skip: !source, timeout: 20000 }, async () => {
  const runtime = sourceRuntime(source);
  const { Context } = await runtime.load('@deepseek-ai/cordis');
  const prerequisites = [];
  for (const name of ['@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-session-store', '@deepseek-ai/dsh-session-data-persisted', '@deepseek-ai/dsh-session-projection',
    '@deepseek-ai/dsh-system-prompt', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-agent']) {
    prerequisites.push((await runtime.load(name)).default);
  }
  const { default: SkillRegistry } = await runtime.load('@deepseek-ai/dsh-skill');
  const SkillTool = await runtime.load('@deepseek-ai/dsh-tool-skill');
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
  const { default: FsLocal } = await runtime.load('@deepseek-ai/dsh-fs-local');
  const { default: WorkingDirectory } = await runtime.load('@deepseek-ai/dsh-working-directory');
  const { MockAdapter, textResponse } = await runtime.file('packages/core/agent-loop/tests/mock-adapter.ts');
  const { defineTool } = await runtime.load('@deepseek-ai/dsh-tools');
  const { executeModelToolFixture } = await runtime.load('@deepseek-ai/dsh-tool-testkit');
  const { ConnectionAuthentication } = await runtime.file('packages/client/connection/src/authentication.ts');
  const { HostConnectionService } = await runtime.file('packages/client/connection/src/rpc-host.ts');
  const { createWebConnectionRpc } = await runtime.file('packages/client/connection/src/client/rpc.ts');
  const plugin = await import('../lib/index.js');
  const { RETENTION_MS } = await import('../lib/policy-store.js');
  const base = fileURLToPath(new URL('../.agent-work/tmp/profile-retention/', import.meta.url));
  mkdirSync(base, { recursive: true });
  const home = mkdtempSync(join(base, 'continuation-'));
  mkdirSync(join(home, 'agents'));
  const file = join(home, 'agents', 'reader.toml');
  const config = '# existing comment\nprovider="mock"\nmodel="child-model" # keep model comment\nreasoning_effort="high"\ndescription="Original reader"\ndeveloper_instruction="Retained read-only persona"\ntool_whitelist=["read"]\n';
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
    await ctx.plugin(FsLocal);
    await ctx.plugin(WorkingDirectory, { defaultDirectory: home });
    await ctx.plugin(SkillRegistry);
    await ctx.plugin(SkillTool);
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
    const generalAdapter = new MockAdapter([textResponse('general done')], {
      efforts: [{ id: 'max', name: 'Max' }], defaultEffort: 'max',
    });
    generalAdapter.listModels = async provider => [{ provider, id: 'general-model', name: 'General Test Model' }];
    ctx.llm.registerAdapter(['general-provider'], generalAdapter);
    await ctx.plugin({ apply: scope => { new ConnectionAuthentication(scope); new HostConnectionService(scope, ['127.0.0.1'], {}); } });
    const hostConnection = ctx.get('connection');
    const handle = hostConnection.createSharedFetchHandler('/api');
    const browserRpc = createWebConnectionRpc((path, init) => handle.fetch(new Request(new URL(path, 'http://127.0.0.1/'), init), hostConnection.browserPeer));
    const settingsCall = (method, payload) => browserRpc.call('/api', 'dsh-subagent', { method, payload });
    installed = ctx.plugin(plugin);
    await installed;
    const parent = await ctx.agentLoop.create(randomUUID(), { provider: 'mock', model: 'parent-model', reasoningEffort: 'high' });
    const signal = new AbortController().signal;
    const call = (name, args = {}) => executeModelToolFixture(parent.ctx, { callId: randomUUID(), name, arguments: args, agent: parent, signal });
    const skillName = 'dsh-subagent-profile';
    const catalog = await ctx.skills.list({ scope: parent });
    assert.equal(catalog.find(skill => skill.name === skillName)?.description, 'Create or verify a DSH subagent TOML profile.');
    const loadedSkill = await call('skill', { name: skillName });
    assert.equal(loadedSkill.isError, false, JSON.stringify(loadedSkill));
    assert.match(loadedSkill.value.content, /<DSH_HOME>\/agents\/<name>\.toml/);
    assert.match(loadedSkill.value.content, /Listing verifies discovery and TOML parsing only/);
    assert.equal(ctx.tools.get('list_subagent_models', parent), undefined);
    assert.ok(ctx.tools.get('list_subagent_profiles', parent));
    const initialCatalog = (await parent.ctx.systemPrompt.assemble({ scope: parent })).contexts.find(context => context.name === 'dsh-subagent:profiles').text;
    assert.match(initialCatalog, /Original reader/);
    const generalPurposeDescription = /- general-purpose: General-purpose agent for researching complex questions/;
    assert.match(initialCatalog, generalPurposeDescription);
    assert.match((await call('list_subagent_profiles')).value, generalPurposeDescription);
    writeFileSync(file, config.replace('Original reader', 'Fresh description'));
    assert.equal((await parent.ctx.systemPrompt.assemble({ scope: parent })).contexts.find(context => context.name === 'dsh-subagent:profiles').text, initialCatalog);
    assert.match((await call('list_subagent_profiles')).value, /Fresh description/);
    assert.deepEqual((await settingsCall('read')).value.localProfiles, [{ name: 'reader', description: 'Fresh description' }]);
    const badName = await settingsCall('readLocal', { name: '../reader' });
    assert.equal(badName.ok, false);
    const original = (await settingsCall('readLocal', { name: 'reader' })).value;
    const before = readFileSync(file, 'utf8');
    const broken = await settingsCall('saveLocal', { ...original, name: 'reader',
      fields: { ...original.fields, tool_blacklist: ['send_*'] } });
    assert.equal(broken.error.code, 'PROTECTED_TOOL_BLACKLIST');
    assert.equal(readFileSync(file, 'utf8'), before);
    const fields = {
      provider: 'mock', model: 'child-model', reasoning_effort: 'high', description: 'Edited reader',
      developer_instruction: 'Edited read-only persona', tool_whitelist: ['read'], tool_blacklist: ['write'],
    };
    const stored = await settingsCall('saveLocal', { ...original, name: 'reader', fields });
    assert.equal(stored.ok, true);
    assert.deepEqual((await settingsCall('readLocal', { name: 'reader' })).value.fields, fields);
    const updated = readFileSync(file, 'utf8');
    assert.match(updated, /^# existing comment$/m);
    assert.match(updated, /^model="child-model" # keep model comment$/m);
    const stale = await settingsCall('saveLocal', { ...original, name: 'reader' });
    assert.equal(stale.error.code, 'PROFILE_FILE_CHANGED');
    assert.equal(readFileSync(file, 'utf8'), updated);

    const added = { name: 'created-in-settings', fields: { ...fields, tool_whitelist: [], tool_blacklist: undefined } };
    const created = await settingsCall('createLocal', added);
    assert.equal(created.ok, true);
    assert.deepEqual((await settingsCall('readLocal', { name: added.name })).value.fields, created.value.fields);
    assert.deepEqual(created.value.fields.tool_whitelist, []);
    assert.equal(created.value.fields.tool_blacklist, undefined);
    assert.match((await call('list_subagent_profiles')).value, /created-in-settings: Edited reader/);
    const duplicate = await settingsCall('createLocal', { ...added, fields: { ...added.fields, description: 'Overwrite' } });
    assert.equal(duplicate.error.code, 'PROFILE_ALREADY_EXISTS');
    assert.deepEqual((await settingsCall('readLocal', { name: added.name })).value, created.value);

    const observed = [];
    // Creation listeners can run before later plugin listeners after reload.
    // Assert at the execution boundary, after all awaited initialization has completed.
    ctx.on('agent/pre-step', async ({ agent }, next) => {
      if (agent.session.header.origin !== 'subagent') return next();
      assert.ok(ctx.tools.get('send_message', agent));
      assert.ok(ctx.tools.get('read', agent));
      const sections = (await agent.ctx.systemPrompt.assemble({ scope: agent })).sections;
      const persona = sections.find(section => section.name === 'deployment:persona-prefix').text;
      if (agent.model.current().model === 'general-model') {
        assert.ok(ctx.tools.get('write', agent));
        assert.match(persona, /^Given the user's message/);
        assert.match(persona, /NEVER proactively create documentation files/);
      } else {
        assert.equal(ctx.tools.get('write', agent), undefined);
        assert.equal(persona, 'Edited read-only persona');
      }
      if (!observed.includes(agent)) observed.push(agent);
      return next();
    });
    const nextEnd = () => new Promise(resolve => {
      const off = ctx.on('subagent/end', info => { off(); resolve(info); });
    });
    let ending = nextEnd();
    const started = await call('subagent', { profile: 'reader', prompt: 'First task' });
    assert.equal(started.isError, false, JSON.stringify(started));
    const id = started.value.subagentId;
    assert.equal(await ctx.subagents.resolveName(parent, started.value.name, signal), id);
    assert.equal(started.content[0].text, 'started subagent ' + started.value.name);
    const ended = await ending;
    assert.equal(ended.id, id);
    assert.equal(ended.stopReason, 'completed', errors.join('\n') + ctx.logger.buffer.filter(message => message.level <= 1).map(message => message.args.map(value => value?.stack ?? String(value)).join(' ')).join('\n'));
    assert.ok(await ctx.sessionPersistence.stat(id), 'first activation must persist native history before any plugin reload; end=' + JSON.stringify(ended));
    assert.equal(ctx.agents.get(id), undefined, 'the first activation really released its live Agent');
    assert.equal(observed[0].model.current().model, 'child-model');
    await parent.whenIdle();
    const parentRequest = adapter.requests.find(request => request.sessionId === parent.id);
    assert.ok(parentRequest, 'native completion should wake the parent and send a model request');
    const delegation = parentRequest.tools?.find(tool => tool.name === 'subagent');
    assert.ok(delegation, 'the parent request must expose the replacement delegation tool');
    assert.doesNotMatch(delegation.description, /wait_agent|final answer|progress updates/);
    const instructions = JSON.stringify(parentRequest.messages.filter(message => message.role === 'system'));
    assert.match(instructions, /Collect all required subagent results before giving the user a final answer/);
    assert.match(instructions, /use wait_agent if available/);
    assert.match(instructions, /A timeout is not completion/);
    assert.match(instructions, /finished only when its completion is confirmed/);
    assert.doesNotMatch(instructions, /end your turn instead of sleeping/);
    // Reopen the real native domain; no cached object from the prior plugin can restore policy.
    await installed.dispose();
    assert.equal((await ctx.skills.list({ scope: parent })).some(skill => skill.name === skillName), false);
    unlinkSync(file);
    installed = ctx.plugin(plugin);
    await installed;
    ending = nextEnd();
    const messageId = await ctx.subagents.sendMessage(parent, id, [{ type: 'text', text: 'Continue old task' }], { signal });
    assert.equal(typeof messageId, 'string');
    assert.equal((await ending).id, id);
    assert.equal(observed.length, 2);
    assert.notEqual(observed[0], observed[1]);
    assert.equal(observed[1].model.current().model, 'child-model');
    assert.equal(observed[1].model.current().reasoningEffort, 'high');
    const attempts = adapter.requests.filter(request => request.sessionId === id);
    assert.ok(attempts.length >= 2);
    for (const request of attempts) {
      assert.equal(request.model, 'child-model');
      assert.ok(request.tools.some(tool => tool.name === 'send_message'));
      assert.ok(!request.tools.some(tool => tool.name === 'write'));
      assert.match(JSON.stringify(request.messages), /Edited read-only persona/);
    }
    await parent.whenIdle();
    const table = ctx.storageDomain.get('dsh_subagent_policies').table('children');
    await table.update(id, record => ({ ...record, lastUsedAt: Date.now() - RETENTION_MS - 1 }));
    await installed.dispose();
    installed = ctx.plugin(plugin);
    await installed;
    assert.equal(ctx.storageDomain.get('dsh_subagent_policies').table('children').get(id), undefined);
    assert.ok(await ctx.sessionPersistence.stat(id), 'native history survives sidecar cleanup');
    await assert.rejects(() => ctx.subagents.sendMessage(parent, id, [{ type: 'text', text: 'Expired follow-up' }], { signal }),
      error => { const chain = []; for (let current = error; current; current = current.cause) chain.push(current.message);
        return chain.join(' ').includes('POLICY_SNAPSHOT_UNAVAILABLE'); });
    assert.equal(observed.length, 2, 'expired history must not run without its restrictions');
    assert.equal(ctx.agents.get(id), undefined);

    // Native depth rejection rolls back the pre-start sidecar without inventing a lifecycle.
    writeFileSync(file, config);
    await installed.dispose();
    installed = ctx.plugin(plugin, { maxDepth: 0 });
    await installed;
    const rejected = await call('subagent', { profile: 'reader', prompt: 'Forbidden depth' });
    assert.equal(rejected.isError, true);
    assert.equal(ctx.storageDomain.get('dsh_subagent_policies').table('children').size, 0);
    const childSessions = (await ctx.sessionPersistence.list()).filter(session => session.header.origin === 'subagent');
    assert.deepEqual(childSessions.map(session => session.header.id), [id], 'failed startup publishes no new child');

    await installed.dispose();
    installed = ctx.plugin(plugin);
    await installed;
    const unconfigured = await call('subagent', { profile: 'general-purpose', prompt: 'Must require configuration' });
    assert.equal(unconfigured.isError, true);
    assert.match(JSON.stringify(unconfigured), /GENERAL_PURPOSE_NOT_CONFIGURED/);
    const initialSettings = await settingsCall('read');
    assert.equal(initialSettings.ok, true);
    assert.equal(initialSettings.value.route, null);
    assert.ok(initialSettings.value.models.some(entry => entry.provider === 'general-provider' && entry.name === 'General Test Model'));
    const route = { provider: 'general-provider', model: 'general-model' };
    assert.deepEqual(await settingsCall('efforts', route), { ok: true, value: [{ id: 'max', name: 'Max' }] });
    const partial = await settingsCall('save', route);
    assert.equal(partial.ok, false);
    const invalid = await settingsCall('save', { ...route, reasoning_effort: 'high' });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, 'REASONING_EFFORT_UNAVAILABLE');
    assert.equal((await settingsCall('read')).value.route, null);
    const configured = { ...route, reasoning_effort: 'max' };
    assert.deepEqual(await settingsCall('save', configured), { ok: true, value: configured });
    assert.deepEqual((await settingsCall('read')).value.route, configured);
    await installed.dispose();
    await assert.rejects(() => settingsCall('read'), /HTTP 404/);
    installed = ctx.plugin(plugin);
    await installed;
    assert.deepEqual((await settingsCall('read')).value.route, configured);
    ending = nextEnd();
    const general = await call('subagent', { profile: 'general-purpose', prompt: 'Complete a general task' });
    assert.equal(general.isError, false, JSON.stringify(general));
    const generalEnd = await ending;
    assert.equal(generalEnd.id, general.value.subagentId);
    assert.equal(generalEnd.stopReason, 'completed');
    const generalAgent = observed.at(-1);
    assert.equal(generalAgent.id, general.value.subagentId);
    assert.equal(generalAgent.model.current().provider, 'general-provider');
    assert.equal(generalAgent.model.current().model, 'general-model');
    assert.equal(generalAgent.model.current().reasoningEffort, 'max');
    assert.equal(generalAdapter.requests[0].reasoningEffort, 'max');
  } finally {
    await installed?.dispose();
    await ctx.fiber.dispose();
    runtime.dispose();
    if (oldHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = oldHome;
  }
});
