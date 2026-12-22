import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { Session, SessionId } from '@deepseek-ai/dsh-session';
import { NativeToolRegistry } from '@deepseek-ai/dsh-tools/pipeline';
import { createScope, scopeParentOf } from '@deepseek-ai/dsh-scope';
import { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ProfilePolicy, ReadProfile } from './profile-core.js';
import type { PolicyStore } from './policy-store.js';
import type {} from '@deepseek-ai/dsh-subagent';
import { randomUUID } from 'node:crypto';
import { ProfileError, assertModelRoute, assertToolNames, errorDetails, parseProfileLabel, profileLabel, resolveToolFilter } from './profile-core.js';

const rootMasks = new WeakSet<Agent>();
const deniedOnRoot = ['subagent_fork', 'list_subagent_models'];
const POLICY_MARKER = Symbol.for('dsh-subagent.retained-policy.v1');
type PolicyAgent = Agent & { [POLICY_MARKER]?: ProfilePolicy };
export const liveChildPolicy = (agent: Agent) => (agent as PolicyAgent)[POLICY_MARKER];

// PTC exposes only run_code at the root. Read the same scoped registrations
// through a private native view without replacing the Agent's own root.
function toolNames(agent: Agent, includeRootMask = false): string[] {
  const direct = agent.ctx.tools.getAll(agent);
  const parent = scopeParentOf(agent);
  // A child inherits today's preset, including late arrivals, not the root's
  // local deny or a snapshot taken before a preset switch.
  const names = (source: Pick<NativeToolRegistry, 'getAll'>) => {
    const visible = new Set(source.getAll(agent).map(tool => tool.name));
    if (includeRootMask && rootMasks.has(agent)) {
      for (const tool of source.getAll(parent)) if (deniedOnRoot.includes(tool.name)) visible.add(tool.name);
    }
    return [...visible];
  };
  if (!direct.some(tool => tool.name === 'run_code')) return names(agent.ctx.tools);
  const view = createScope(agent.ctx, {});
  try {
    const registrations = new NativeToolRegistry();
    view.ctx.tools.setRoot(registrations);
    return names(registrations);
  } finally { void view.dispose(); }
}

export function parentToolNames(agent: Agent) {
  return toolNames(agent, true);
}

/** Root-only entry replacement; children retain native delegation and its recursion policy. */
export function installRootRouting(agent: Agent, definition: ToolDefinition, listDefinition?: ToolDefinition) {
  const disposers: (() => void)[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    rootMasks.delete(agent);
    for (const release of disposers.reverse()) release();
  };
  try {
    rootMasks.add(agent);
    disposers.push(agent.ctx.tools.register(definition));
    if (listDefinition) disposers.push(agent.ctx.tools.register(listDefinition));
    // A deny may precede registration. This also covers late-loaded PTC bindings.
    disposers.push(agent.ctx.tools.restrict({ deny: deniedOnRoot }));
  } catch (error) { dispose(); throw error; }
  return dispose;
}

export function profileIdentityFromSession(session: Session) {
  if (session?.header?.origin !== 'subagent') return undefined;
  const event = session.snapshotEvents(session.inheritedEventCount ?? 0).find(e => e.type === 'subagent/descriptor');
  return parseProfileLabel((event?.data as { label?: unknown } | undefined)?.label);
}

export function profilePolicy(profile: ProfilePolicy): ProfilePolicy {
  return { name: profile.name,
    ...(profile.developer_instruction === undefined ? {} : { developer_instruction: profile.developer_instruction }),
    ...(profile.tool_whitelist === undefined ? {} : { tool_whitelist: [...profile.tool_whitelist] }),
    ...(profile.tool_blacklist === undefined ? {} : { tool_blacklist: [...profile.tool_blacklist] }),
  };
}

export function installChildPolicy(agent: Agent, profile: ProfilePolicy) {
  const child = agent.ctx;
  const names = toolNames(agent);
  assertToolNames(profile, names);
  if (profile.tool_whitelist !== undefined || profile.tool_blacklist !== undefined) {
    child.tools.restrict(resolveToolFilter(profile, names));
    // CUA registers guidance separately. Respect child-local tools and late
    // registrations, including PTC bindings, instead of guessing from the TOML.
    child.on('system-prompt/assemble', async (_assembly, context, next) => {
      const result = await next();
      if (context.scope !== agent) return result;
      const guidance = result.sections.find(section => section.name === 'computer-use:dsh-cua');
      if (guidance && !toolNames(agent).some(name => name === 'cua' || name === 'cua_run_code')) {
        guidance.text = '';
      }
      return result;
    });
  }
  if (profile.developer_instruction?.trim()) child.systemPrompt.section({
    name: 'deployment:persona-prefix',
    order: child.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    text: profile.developer_instruction,
  });
}

export function ensureChildPolicy(agent: Agent, policy: ProfilePolicy) {
  if (liveChildPolicy(agent)) return;
  installChildPolicy(agent, policy);
  (agent as PolicyAgent)[POLICY_MARKER] = policy;
}

export async function spawnProfiled({ ctx, agent, args, read, store, signal, maxDepth }: {
  ctx: Context; agent: Agent; args: { profile: string; prompt: string; description?: string; cwd?: string };
  read: ReadProfile; store: PolicyStore; signal: AbortSignal; maxDepth?: number | 'provider-managed';
}) {
  if (typeof args.profile !== 'string' || !args.profile.trim()) throw new ProfileError('PROFILE_REQUIRED', 'subagent requires a nonempty profile');
  if (typeof args.prompt !== 'string' || !args.prompt.trim()) throw new ProfileError('PROMPT_REQUIRED', 'subagent requires a nonempty prompt');
  const profile = read(args.profile);
  assertToolNames(profile, parentToolNames(agent));
  await assertModelRoute(ctx.llm, profile, signal);
  const backend = ctx.subagents.getProvider('spawn');
  if (!backend || backend.inheritsParentContext || !backend.capabilities?.agentOptions || backend.continuable !== true) {
    throw new ProfileError('SPAWN_BACKEND_UNAVAILABLE', 'official continuable spawn backend is unavailable');
  }
  signal.throwIfAborted();
  const cap = ctx.subagents.resolveMaxDepth(maxDepth);
  const childId = randomUUID() as SessionId;
  const policy = profilePolicy(profile);
  const unpin = store.pin(childId);
  // The accepted call owns initialization until start settles, even if the routing plugin unloads.
  const releaseInitializer = ctx[Context.root].on('agent/created', ({ agent: child }) => {
    if (child.id === childId) ensureChildPolicy(child, policy);
    return undefined;
  });
  try {
    await store.capture(childId, policy);
    signal.throwIfAborted();
    const started = await ctx.subagents.startActivation({
      provider: 'spawn', childId, label: profileLabel(profile, args.description || args.prompt.slice(0, 75)),
      parent: agent, ...(cap === undefined ? {} : { maxDepth: cap }),
      prompt: [{ type: 'text', text: args.prompt }], ...(args.cwd === undefined ? {} : { cwd: args.cwd }),
      agentOptions: { provider: profile.provider, model: profile.model, reasoningEffort: profile.reasoning_effort as ReasoningEffortId },
      signal, delivery: 'parent',
    });
    return { kind: 'activation' as const, name: started.name, subagentId: String(started.childId) };
  } catch (error) {
    try { await store.forget(childId); }
    catch (cleanupError) { ctx.logger.warn('dsh-subagent: failed startup snapshot cleanup: ' + errorDetails(cleanupError).message); }
    if (error instanceof ProfileError) throw error;
    throw new ProfileError('SPAWN_FAILED', 'failed to spawn profile "' + profile.name + '": '
      + (errorDetails(error).code ? '[DSH:' + errorDetails(error).code + '] ' : '') + errorDetails(error).message, { cause: error });
  } finally { releaseInitializer(); unpin(); }
}
