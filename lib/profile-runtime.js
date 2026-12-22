import { ProfileError, assertModelRoute, assertToolNames, errorDetails, parseProfileLabel, profileLabel, resolveToolFilter } from "./profile-core.js";
import { NativeToolRegistry } from "@deepseek-ai/dsh-tools/pipeline";
import { createScope, scopeParentOf } from "@deepseek-ai/dsh-scope";
import { Context } from "@deepseek-ai/cordis";
import { randomUUID } from "node:crypto";
// src/profile-runtime.ts
const rootMasks = /* @__PURE__ */ new WeakSet();
const deniedOnRoot = ["subagent_fork", "list_subagent_models"];
const POLICY_MARKER = Symbol.for("dsh-subagent.retained-policy.v1");
const liveChildPolicy = (agent) => agent[POLICY_MARKER];
function toolNames(agent, includeRootMask = false) {
	const direct = agent.ctx.tools.getAll(agent);
	const parent = scopeParentOf(agent);
	const names = (source) => {
		const visible = new Set(source.getAll(agent).map((tool) => tool.name));
		if (includeRootMask && rootMasks.has(agent)) {
			for (const tool of source.getAll(parent)) if (deniedOnRoot.includes(tool.name)) visible.add(tool.name);
		}
		return [...visible];
	};
	if (!direct.some((tool) => tool.name === "run_code")) return names(agent.ctx.tools);
	const view = createScope(agent.ctx, {});
	try {
		const registrations = new NativeToolRegistry();
		view.ctx.tools.setRoot(registrations);
		return names(registrations);
	} finally {
		view.dispose();
	}
}
function parentToolNames(agent) {
	return toolNames(agent, true);
}
/** Root-only entry replacement; children retain native delegation and its recursion policy. */
function installRootRouting(agent, definition, listDefinition) {
	const disposers = [];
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
		disposers.push(agent.ctx.tools.restrict({ deny: deniedOnRoot }));
	} catch (error) {
		dispose();
		throw error;
	}
	return dispose;
}
function profileIdentityFromSession(session) {
	if (session?.header?.origin !== "subagent") return void 0;
	const event = session.snapshotEvents(session.inheritedEventCount ?? 0).find((e) => e.type === "subagent/descriptor");
	return parseProfileLabel((event?.data)?.label);
}
function profilePolicy(profile) {
	return {
		name: profile.name,
		...profile.developer_instruction === void 0 ? {} : { developer_instruction: profile.developer_instruction },
		...profile.tool_whitelist === void 0 ? {} : { tool_whitelist: [...profile.tool_whitelist] },
		...profile.tool_blacklist === void 0 ? {} : { tool_blacklist: [...profile.tool_blacklist] }
	};
}
function installChildPolicy(agent, profile) {
	const child = agent.ctx;
	const names = toolNames(agent);
	assertToolNames(profile, names);
	if (profile.tool_whitelist !== void 0 || profile.tool_blacklist !== void 0) {
		child.tools.restrict(resolveToolFilter(profile, names));
		child.on("system-prompt/assemble", async (_assembly, context, next) => {
			const result = await next();
			if (context.scope !== agent) return result;
			const guidance = result.sections.find((section) => section.name === "computer-use:dsh-cua");
			if (guidance && !toolNames(agent).some((name) => name === "cua" || name === "cua_run_code")) guidance.text = "";
			return result;
		});
	}
	if (profile.developer_instruction?.trim()) child.systemPrompt.section({
		name: "deployment:persona-prefix",
		order: child.systemPrompt.getSectionOrder("DEPLOYMENT_PERSONA_PREFIX"),
		text: profile.developer_instruction
	});
}
function ensureChildPolicy(agent, policy) {
	if (liveChildPolicy(agent)) return;
	installChildPolicy(agent, policy);
	agent[POLICY_MARKER] = policy;
}
async function spawnProfiled({ ctx, agent, args, read, store, signal, maxDepth }) {
	if (typeof args.profile !== "string" || !args.profile.trim()) throw new ProfileError("PROFILE_REQUIRED", "subagent requires a nonempty profile");
	if (typeof args.prompt !== "string" || !args.prompt.trim()) throw new ProfileError("PROMPT_REQUIRED", "subagent requires a nonempty prompt");
	const profile = read(args.profile);
	assertToolNames(profile, parentToolNames(agent));
	await assertModelRoute(ctx.llm, profile, signal);
	const backend = ctx.subagents.getProvider("spawn");
	if (!backend || backend.inheritsParentContext || !backend.capabilities?.agentOptions || backend.continuable !== true) throw new ProfileError("SPAWN_BACKEND_UNAVAILABLE", "official continuable spawn backend is unavailable");
	signal.throwIfAborted();
	const cap = ctx.subagents.resolveMaxDepth(maxDepth);
	const childId = randomUUID();
	const policy = profilePolicy(profile);
	const unpin = store.pin(childId);
	const releaseInitializer = ctx[Context.root].on("agent/created", ({ agent: child }) => {
		if (child.id === childId) ensureChildPolicy(child, policy);
	});
	try {
		await store.capture(childId, policy);
		signal.throwIfAborted();
		const started = await ctx.subagents.startActivation({
			provider: "spawn",
			childId,
			label: profileLabel(profile, args.description || args.prompt.slice(0, 75)),
			parent: agent,
			...cap === void 0 ? {} : { maxDepth: cap },
			prompt: [{
				type: "text",
				text: args.prompt
			}],
			...args.cwd === void 0 ? {} : { cwd: args.cwd },
			agentOptions: {
				provider: profile.provider,
				model: profile.model,
				reasoningEffort: profile.reasoning_effort
			},
			signal,
			delivery: "parent"
		});
		return {
			kind: "activation",
			name: started.name,
			subagentId: String(started.childId)
		};
	} catch (error) {
		try {
			await store.forget(childId);
		} catch (cleanupError) {
			ctx.logger.warn("dsh-subagent: failed startup snapshot cleanup: " + errorDetails(cleanupError).message);
		}
		if (error instanceof ProfileError) throw error;
		throw new ProfileError("SPAWN_FAILED", "failed to spawn profile \"" + profile.name + "\": " + (errorDetails(error).code ? "[DSH:" + errorDetails(error).code + "] " : "") + errorDetails(error).message, { cause: error });
	} finally {
		releaseInitializer();
		unpin();
	}
}
export { ensureChildPolicy, installChildPolicy, installRootRouting, liveChildPolicy, parentToolNames, profileIdentityFromSession, profilePolicy, spawnProfiled };

//# sourceMappingURL=profile-runtime.js.map