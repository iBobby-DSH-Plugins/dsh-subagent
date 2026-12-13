import { Context as CordisContext } from '@deepseek-ai/cordis';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceRuntime } from './source-runtime.mjs';
import { memoryPolicies } from './policy-fixture.mjs';
import { spawnProfiled } from '../lib/profile-runtime.js';

const root = process.env.DSH_TEST_SOURCE_ROOT;
test('profiled spawn satisfies the actual release activation method', { skip: !root }, async () => {
  const runtime = sourceRuntime(root);
  try {
    const { SubagentRuntime } = await runtime.load('@deepseek-ai/dsh-subagent');
    const profile = { name: 'fixture', provider: 'fixture', model: 'model', reasoning_effort: 'high' };
    const agent = { id: 'parent', ctx: { tools: { getAll: () => [{ name: 'send_message' }] } } };
    const backend = { inheritsParentContext: false, capabilities: { agentOptions: true }, continuable: true };
    let accepted;
    const native = {
      ctx: { get: () => ({ get: () => agent }) },
      expectProvider: () => backend,
      assertCapabilities: (_provider, request) => assert.equal(request.agentOptions.model, 'model'),
      requireManager: () => ({ startLocal: async spec => { accepted = spec; return { childId: spec.childId, name: 'root/reviewer' }; } }),
    };
    const ctx = { [CordisContext.root]: { on: () => () => {} }, logger: { warn() {} },
      llm: { listProviders: () => [{ id: 'fixture' }], resolveCallConfig: async () => ({}) },
      subagents: { getProvider: () => backend, resolveMaxDepth: () => 2,
        startActivation: spec => SubagentRuntime.prototype.startActivation.call(native, spec) },
    };
    const result = await spawnProfiled({ ctx, agent, args: { profile: 'fixture', prompt: 'Inspect', cwd: '/tmp' },
      read: () => profile, store: memoryPolicies().store, signal: new AbortController().signal });
    assert.equal(result.subagentId, accepted.childId);
    assert.equal(accepted.parent, agent);
    assert.equal(accepted.cwd, '/tmp');
    assert.equal(accepted.prompt[0].text, 'Inspect');
  } finally { runtime.dispose(); }
});
