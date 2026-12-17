import z from "@deepseek-ai/schemastery";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { delegationDepthOf } from "@deepseek-ai/dsh-subagent";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { ProfileError, errorDetails } from "./profile-core.js";
import { ensureProfileDirectory, listProfiles, readAvailableProfile } from "./profile-store.js";
import { SETTINGS_KEY, mountProfileSettings, profileSettingsDomain } from "./profile-settings.js";
import { CLEANUP_INTERVAL_MS, PolicyStore, policyDomain } from "./policy-store.js";
import { ensureChildPolicy, installRootRouting, liveChildPolicy, profileIdentityFromSession, spawnProfiled } from "./profile-runtime.js";
// src/index.ts
const name = "dsh-subagent";
const inject = [
	"agents",
	"subagents",
	"tools",
	"systemPrompt",
	"llm",
	"storageDomain"
];
const Config = z.object({ maxDepth: z.union([z.natural().max(Number.MAX_SAFE_INTEGER), z.const("provider-managed")]) });
function profileCatalogText(state) {
	const rows = [...state.profiles.values()].sort((a, b) => a.name.localeCompare(b.name));
	const descriptions = rows.length ? rows.map((p) => "- " + p.name + ": " + (p.description?.trim() || p.name)).join("\n") : "(no profiles available)";
	const diagnostics = [...state.diagnostics].sort(([a], [b]) => a.localeCompare(b));
	return "Named subagent profiles:\n" + descriptions + (diagnostics.length ? "\nUnreadable profiles:\n" + diagnostics.map(([id, error]) => "- " + id + ": " + error.message).join("\n") : "");
}
function profileTool({ ctx, read, store, maxDepth }) {
	return defineTool({
		name: "subagent",
		description: "Delegate a self-contained task using a named Profile. Returns the child name and ID immediately. Use send_message for follow-ups.",
		guidance: {
			section: "tool:subagent",
			order: "TOOL_SUBAGENT",
			retirement: "The subagent delegation instructions no longer apply.",
			text: "## Subagent coordination\n- Delegate independent tasks together when useful. Track their names and continue other work while they run.\n- Collect all required subagent results before giving the user a final answer. If a result is no longer needed, explain why.\n- When only waiting remains, use wait_agent if available. Do not sleep, poll, or use a final answer to yield. A timeout is not completion.\n- Use commentary for progress updates and identify pending results.\n- DSH delivers completion notices. A child message may provide its result earlier. Report a child as finished only when its completion is confirmed.\n- Coordinate overlapping edits, review the integrated diff, and run relevant checks."
		},
		parameters: {
			profile: {
				type: "string",
				required: true,
				description: "Profile name from the catalog; selects the model routing, role and tool policy."
			},
			prompt: {
				type: "string",
				required: true,
				description: "Complete self-contained task; the child has no parent conversation history."
			},
			description: {
				type: "string",
				description: "Short, human-readable task label."
			},
			cwd: {
				type: "string",
				description: "Initial child working directory; defaults to the parent directory."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					kind: {
						type: "string",
						required: true,
						const: "activation"
					},
					name: {
						type: "string",
						required: true
					},
					subagentId: {
						type: "string",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: "started subagent " + value.name
			}]
		},
		isConcurrencySafe: () => true,
		async execute(args, exec) {
			if (!exec.agent) throw new ProfileError("PARENT_REQUIRED", "subagent requires a live parent Agent");
			return spawnProfiled({
				ctx,
				agent: exec.agent,
				args,
				read,
				store,
				signal: exec.signal,
				maxDepth
			});
		}
	});
}
function listProfilesTool(list) {
	return defineTool({
		name: "list_subagent_profiles",
		description: "List current subagent Profile names and responsibilities.",
		parameters: {},
		output: {
			schema: { type: "string" },
			render: (_args, value) => [{
				type: "text",
				text: value
			}]
		},
		isConcurrencySafe: () => true,
		execute: async () => profileCatalogText(list())
	});
}
async function apply(ctx, config = {}) {
	const directory = dshHomePath("agents");
	ensureProfileDirectory(directory);
	ctx.inject(["skills"], (skillCtx) => {
		skillCtx.skills.register({
			name: "dsh-subagent-profile",
			description: "Create or verify a DSH subagent TOML profile.",
			source: "runtime",
			content: "# Create and verify a DSH subagent profile\n\nUse an existing profile if it meets the task's model, role and tool requirements. The built-in `general-purpose` profile requires a saved provider, model and reasoning effort under **Settings → Subagent profiles**. Ask the user to configure it there if it is suitable and has no saved route. Create a profile when the task needs a new role and its scope includes changing DSH profiles. Creating a profile changes the active DSH home's configuration and makes the role available to other chats that use that home.\n\n## Create the TOML file\n\n1. Call `list_subagent_profiles()` to check existing names and roles. Resolve the active DSH home from `DSH_HOME` (normally `~/.dsh` on macOS and Linux when unset). Write the profile to `<DSH_HOME>/agents/<name>.toml`. The filename stem is the profile name and must match `[a-z][a-z0-9_-]{0,63}`. Check the target before writing and preserve existing profiles unless the user asked to update one. Use a regular file.\n2. Use the exact registered provider ID, model ID and a reasoning effort supported by that route. Get them from a known working local profile, the host model picker or the user. Do not infer IDs from display names or copy credentials. If the route cannot be determined, ask for it.\n3. Put reusable role instructions in `developer_instruction` and keep the `description` short. Supply the work for each dispatch separately in its `prompt`. Give the child only the inherited tools its role requires. Omit unused optional fields. The following example needs the three route placeholders replaced before writing.\n\n```toml\nprovider = \"registered-provider-id\"\nmodel = \"exact-model-id\"\nreasoning_effort = \"supported-effort-id\"\ndescription = \"Read-only code exploration\"\ndeveloper_instruction = \"Inspect only the assigned scope and report file and line evidence.\"\ntool_whitelist = [\"read\", \"glob\", \"grep\"]\n```\n\nOnly `provider`, `model` and `reasoning_effort` are required. The other supported fields are `description`, `developer_instruction`, `tool_whitelist` and `tool_blacklist`. Tool lists accept exact names and `*` patterns that match tool names. They filter available tools and provide no filesystem sandbox. `send_message` stays available, as does native structured output when a task requests it. Avoid `bash` and write tools for read-only roles.\n\n## Verify discovery and activation\n\n1. Call `list_subagent_profiles()` again. Confirm the requested name and description appear without a diagnostic for that profile. Listing verifies discovery and TOML parsing only. It does not validate all fields, the model route, the effort or tool availability.\n2. If a real dispatch is authorized, use the first assigned task or a harmless smoke test. For a smoke test call `subagent` with the exact profile name and a self-contained prompt such as `Reply exactly PROFILE_OK without calling any tools or changing files.` The returned ID confirms activation. Wait for DSH's native completion notification and check the actual result before reporting success. If live dispatch is out of scope, report discovery as the only check completed.\n3. On spawn failure, report the returned diagnostic and correct the specific problem if authorized. Check the active home and filename for a missing profile, supported fields for a schema error, exact provider/model/effort for a route error, and the parent tool set for an unavailable tool. Preserve the failed result and keep the requested model and permissions unless the user directs a change.\n\nNew spawns reread the selected TOML. Existing children retain their original route and policy."
		});
	});
	const domain = await ctx.storageDomain.open(policyDomain);
	const store = new PolicyStore(domain.table("children"));
	const settings = await ctx.storageDomain.open(profileSettingsDomain).catch(async (error) => {
		await domain.close();
		throw error;
	});
	const routes = settings.table("routes");
	const roots = /* @__PURE__ */ new Map();
	const children = /* @__PURE__ */ new Map();
	let stopping = false;
	const cleanupAbort = new AbortController();
	let timer;
	ctx.effect(() => async () => {
		stopping = true;
		cleanupAbort.abort();
		if (timer) clearInterval(timer);
		for (const dispose of roots.values()) dispose();
		roots.clear();
		for (const release of children.values()) release();
		children.clear();
		try {
			await store.stop();
		} finally {
			try {
				await settings.close();
			} finally {
				await domain.close();
			}
		}
	}, "dsh-subagent:profile-routing");
	mountProfileSettings(ctx, directory, routes);
	const list = () => listProfiles(directory);
	const attachRoot = (agent) => {
		if (roots.has(agent)) return;
		let catalog;
		try {
			catalog = list();
		} catch (error) {
			catalog = {
				profiles: /* @__PURE__ */ new Map(),
				diagnostics: /* @__PURE__ */ new Map([["<directory>", error instanceof ProfileError ? error : new ProfileError("PROFILE_DIRECTORY_UNAVAILABLE", errorDetails(error).message)]])
			};
		}
		const disposers = [installRootRouting(agent, profileTool({
			ctx,
			read: (name) => readAvailableProfile(directory, name, () => routes.get(SETTINGS_KEY)),
			store,
			maxDepth: config.maxDepth
		}), listProfilesTool(list))];
		try {
			const text = profileCatalogText(catalog) + "\nThe built-in general-purpose profile requires a provider, model and reasoning effort in Settings → Subagent profiles.";
			disposers.push(agent.ctx.systemPrompt.context({
				name: "dsh-subagent:profiles",
				order: agent.ctx.systemPrompt.getContextOrder("SUBAGENT_DELEGATION"),
				text
			}));
			disposers.push(agent.ctx.systemPrompt.context({
				name: "dsh-subagent:depth",
				order: agent.ctx.systemPrompt.getContextOrder("SUBAGENT_DELEGATION"),
				text: () => {
					const cap = ctx.subagents.resolveMaxDepth(config.maxDepth);
					return cap === void 0 ? "" : "Delegation depth: " + delegationDepthOf(agent) + "; maximum child depth: " + cap + ".";
				}
			}));
			roots.set(agent, () => {
				for (const dispose of disposers.reverse()) dispose();
			});
		} catch (error) {
			for (const dispose of disposers.reverse()) dispose();
			throw error;
		}
	};
	const attachChild = async (agent) => {
		if (children.has(agent) || !profileIdentityFromSession(agent.session)) return;
		const live = liveChildPolicy(agent);
		const policy = live ?? store.restore(agent.id);
		const release = store.pin(agent.id);
		children.set(agent, release);
		try {
			if (live) await store.capture(agent.id, live);
			else await store.touch(agent.id);
			ensureChildPolicy(agent, policy);
		} catch (error) {
			children.delete(agent);
			release();
			throw error;
		}
	};
	const touch = (agent) => {
		if (stopping || !children.has(agent)) return;
		store.touch(agent.id).catch((error) => ctx.logger.warn("dsh-subagent: activity timestamp write failed: " + errorDetails(error).message));
	};
	ctx.on("agent/created", async ({ agent }) => {
		if (agent.session.header.origin !== "subagent") attachRoot(agent);
		else await attachChild(agent);
	});
	ctx.on("agent/status", ({ agent }) => {
		touch(agent);
	});
	ctx.on("agent/inbox/inserted", ({ agent }) => {
		touch(agent);
	});
	ctx.on("agent/disposed", ({ agent }) => {
		roots.get(agent)?.();
		roots.delete(agent);
		const release = children.get(agent);
		if (!release) return;
		children.delete(agent);
		store.touch(agent.id).catch((error) => ctx.logger.warn("dsh-subagent: final activity write failed: " + errorDetails(error).message)).finally(release);
	});
	for (const agent of ctx.agents.list()) if (agent.session.header.origin !== "subagent") attachRoot(agent);
	else await attachChild(agent);
	const sweep = () => store.sweep(async (id) => {
		if (ctx.agents.get(id)) return true;
		const query = ctx.get("sessionQuery");
		if (!query) return true;
		try {
			const observation = await query.observeSession(id, { signal: cleanupAbort.signal });
			try {
				const inbox = observation.projections?.values.inbox;
				return !inbox || inbox["next-turn"].length > 0 || inbox["next-step"].length > 0;
			} finally {
				observation[Symbol.dispose]();
			}
		} catch (error) {
			if (errorDetails(error).code === "SESSION_QUERY_SESSION_NOT_FOUND") return false;
			ctx.logger.warn("dsh-subagent: skipped policy cleanup for " + id + ": " + errorDetails(error).message);
			return true;
		}
	}).catch((error) => {
		ctx.logger.warn("dsh-subagent: policy cleanup failed: " + errorDetails(error).message);
	});
	await sweep();
	if (stopping) return;
	timer = setInterval(() => {
		sweep();
	}, CLEANUP_INTERVAL_MS);
	timer.unref?.();
}
export { Config, apply, inject, listProfilesTool, name, profileCatalogText, profileTool };

//# sourceMappingURL=index.js.map