import { closeSync, constants, fchmodSync, fstatSync, linkSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { PROFILE_FIELDS, PROFILE_NAME, ProfileError, errorDetails, validateProfile } from "./profile-core.js";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import toml from "@iarna/toml";
import { getStaticTOMLValue, parseTOML } from "toml-eslint-parser";
// src/profile-store.ts
const generalPurpose = Object.freeze({
	name: "general-purpose",
	description: "General-purpose agent for researching complex questions, searching for code, and executing multi-step tasks. When you are searching for a keyword or file and are not confident that you will find the right match in the first few tries use this agent to perform the search for you.",
	developer_instruction: [
		"Given the user's message, you should use the tools available to complete the task. Complete the task fully—don't gold-plate, but don't leave it half-done. When you complete the task, respond with a concise report covering what was done and any key findings — the caller will relay this to the user, so it only needs the essentials.",
		"",
		"Your strengths:",
		"- Searching for code, configurations, and patterns across large codebases",
		"- Analyzing multiple files to understand system architecture",
		"- Investigating complex questions that require exploring many files",
		"- Performing multi-step research tasks",
		"",
		"Guidelines:",
		"- For file searches: search broadly when you don't know where something lives. Use Read when you know the specific file path.",
		"- For analysis: Start broad and narrow down. Use multiple search strategies if the first doesn't yield results.",
		"- Be thorough: Check multiple locations, consider different naming conventions, look for related files.",
		"- NEVER create files unless they're absolutely necessary for achieving your goal. ALWAYS prefer editing an existing file to creating a new one.",
		"- NEVER proactively create documentation files (*.md) or README files. Only create documentation files if explicitly requested."
	].join("\n")
});
function ensureProfileDirectory(directory) {
	mkdirSync(directory, { recursive: true });
}
const MAX_PROFILE_BYTES = 262144;
function readSource(directory, name) {
	if (!PROFILE_NAME.test(name)) throw new ProfileError("INVALID_PROFILE_NAME", "invalid profile name: " + name);
	let fd;
	try {
		fd = openSync(join(directory, name + ".toml"), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
		const stat = fstatSync(fd);
		if (!stat.isFile()) throw new ProfileError("INVALID_PROFILE_FILE", name + ": expected a regular TOML file");
		if (stat.size > 262144) throw new ProfileError("PROFILE_TOO_LARGE", name + ": exceeds 256 KiB");
		const source = readFileSync(fd);
		if (source.length > 262144) throw new ProfileError("PROFILE_TOO_LARGE", name + ": exceeds 256 KiB");
		return {
			source,
			stat
		};
	} catch (error) {
		if (error instanceof ProfileError) throw error;
		const code = errorDetails(error).code;
		if (code === "ENOENT") throw new ProfileError("PROFILE_NOT_FOUND", "unknown profile: " + name, { cause: error });
		if (code === "ELOOP") throw new ProfileError("INVALID_PROFILE_FILE", name + ": symlinks are not supported", { cause: error });
		throw new ProfileError("PROFILE_READ_ERROR", name + ": " + errorDetails(error).message, { cause: error });
	} finally {
		if (fd !== void 0) closeSync(fd);
	}
}
function parseSource(name, source) {
	try {
		return toml.parse(source);
	} catch (error) {
		throw new ProfileError("TOML_PARSE_ERROR", name + ": " + errorDetails(error).message, { cause: error });
	}
}
function readDocument(directory, name) {
	return parseSource(name, readSource(directory, name).source.toString("utf8"));
}
function revision(source) {
	return createHash("sha256").update(source).digest("hex");
}
function localDocument(name, source) {
	const text = source.toString("utf8");
	if (!Buffer.from(text).equals(source)) throw new ProfileError("INVALID_PROFILE_FILE", name + ": expected UTF-8 TOML");
	const input = parseSource(name, text);
	const unsupported = Object.keys(input).filter((key) => !PROFILE_FIELDS.has(key));
	if (unsupported.length) throw new ProfileError("UNSUPPORTED_FIELD", name + ": unsupported fields " + unsupported.join(", "));
	return {
		text,
		input
	};
}
function profileFields({ name: _, tool_whitelist, tool_blacklist, ...fields }) {
	return {
		...fields,
		...tool_whitelist === void 0 ? {} : { tool_whitelist: [...tool_whitelist] },
		...tool_blacklist === void 0 ? {} : { tool_blacklist: [...tool_blacklist] }
	};
}
function readLocalProfileDocument(directory, name) {
	const { source } = readSource(directory, name);
	const { input } = localDocument(name, source);
	try {
		return {
			fields: profileFields(validateProfile(name, input)),
			revision: revision(source)
		};
	} catch (error) {
		const text = (key) => typeof input[key] === "string" ? input[key] : void 0;
		const list = (key) => Array.isArray(input[key]) ? input[key].filter((value) => typeof value === "string") : void 0;
		return {
			revision: revision(source),
			diagnostic: errorDetails(error).message,
			fields: {
				provider: text("provider") ?? "",
				model: text("model") ?? "",
				reasoning_effort: text("reasoning_effort") ?? "",
				description: text("description"),
				developer_instruction: text("developer_instruction"),
				tool_whitelist: list("tool_whitelist"),
				tool_blacklist: list("tool_blacklist")
			}
		};
	}
}
/** Update value ranges without reformatting unrelated fields or comments. */
function updateProfileText(name, content, before, fields) {
	const nodes = parseTOML(content).body[0].body;
	const pending = new Map(Object.entries(fields));
	const edits = [];
	const newline = content.includes("\r\n") ? "\r\n" : "\n";
	const encode = (value) => toml.stringify.value(value).replace(/\r?\n/g, newline);
	for (const node of nodes) {
		if (node.type !== "TOMLKeyValue" || node.key.keys.length !== 1) throw new ProfileError("UNSUPPORTED_FIELD", name + ": expected top-level profile fields");
		const key = getStaticTOMLValue(node.key.keys[0]);
		const value = pending.get(key);
		pending.delete(key);
		const previous = before[key];
		if (previous === value || Array.isArray(previous) && Array.isArray(value) && previous.length === value.length && previous.every((item, index) => item === value[index])) continue;
		const [start, end] = value === void 0 ? node.range : node.value.range;
		edits.push({
			start,
			end,
			text: value === void 0 ? "" : encode(value)
		});
	}
	let updated = content;
	for (const { start, end, text } of edits.reverse()) updated = updated.slice(0, start) + text + updated.slice(end);
	for (const [key, value] of pending) {
		if (value === void 0) continue;
		if (updated && !updated.endsWith("\n")) updated += newline;
		updated += key + " = " + encode(value) + newline;
	}
	return updated;
}
function writeProfileAtomically(directory, name, bytes, publish, mode = 384) {
	if (bytes.length > 262144) throw new ProfileError("PROFILE_TOO_LARGE", name + ": exceeds 256 KiB");
	const temporary = join(directory, "." + randomUUID() + ".profile-edit");
	const fd = openSync(temporary, "wx", 384);
	try {
		try {
			writeFileSync(fd, bytes);
			fchmodSync(fd, mode);
		} finally {
			closeSync(fd);
		}
		publish(temporary, join(directory, name + ".toml"));
	} finally {
		try {
			unlinkSync(temporary);
		} catch (error) {
			if (errorDetails(error).code !== "ENOENT") throw error;
		}
	}
}
function replaceLocalProfileDocument(directory, name, input, expected) {
	const fields = profileFields(validateProfile(name, input));
	const current = readSource(directory, name);
	const changed = () => new ProfileError("PROFILE_FILE_CHANGED", name + ".toml changed on disk. Reload the file before saving.");
	if (revision(current.source) !== expected) throw changed();
	const original = localDocument(name, current.source);
	const source = updateProfileText(name, original.text, original.input, fields);
	const bytes = Buffer.from(source);
	validateProfile(name, parseSource(name, source));
	if (!bytes.equals(current.source)) writeProfileAtomically(directory, name, bytes, (temporary, target) => {
		const latest = readSource(directory, name);
		if (latest.stat.ino !== current.stat.ino || latest.stat.dev !== current.stat.dev || latest.stat.mode !== current.stat.mode || !latest.source.equals(current.source)) throw changed();
		renameSync(temporary, target);
	}, current.stat.mode & 511);
	return {
		fields,
		revision: revision(bytes)
	};
}
function createLocalProfileDocument(directory, name, input) {
	const fields = profileFields(validateProfile(name, input));
	const bytes = Buffer.from(toml.stringify(fields));
	writeProfileAtomically(directory, name, bytes, (temporary, target) => {
		try {
			linkSync(temporary, target);
		} catch (error) {
			if (errorDetails(error).code === "EEXIST") throw new ProfileError("PROFILE_ALREADY_EXISTS", name + ".toml already exists");
			throw error;
		}
	});
	return {
		fields,
		revision: revision(bytes)
	};
}
/** Read only the selected file, afresh, for each spawn. */
function readProfile(directory, name) {
	return validateProfile(name, readDocument(directory, name));
}
function readAvailableProfile(directory, name, getRoute) {
	try {
		return readProfile(directory, name);
	} catch (error) {
		if (name !== generalPurpose.name || !(error instanceof ProfileError) || error.code !== "PROFILE_NOT_FOUND") throw error;
		const route = getRoute();
		if (!route) throw new ProfileError("GENERAL_PURPOSE_NOT_CONFIGURED", "Set a provider, model and reasoning effort in Settings → Subagent profiles → general-purpose.");
		return {
			...generalPurpose,
			...route
		};
	}
}
function hasGeneralPurposeOverride(directory) {
	try {
		readProfile(directory, generalPurpose.name);
	} catch (error) {
		if (error instanceof ProfileError && error.code === "PROFILE_NOT_FOUND") return false;
	}
	return true;
}
function scan(directory, read) {
	const profiles = /* @__PURE__ */ new Map();
	const diagnostics = /* @__PURE__ */ new Map();
	let entries;
	try {
		entries = readdirSync(directory).filter((name) => name.endsWith(".toml")).sort();
	} catch (error) {
		throw new ProfileError("PROFILE_DIRECTORY_UNAVAILABLE", errorDetails(error).message, { cause: error });
	}
	for (const entry of entries) {
		const name = entry.slice(0, -5);
		try {
			profiles.set(name, read(name));
		} catch (error) {
			diagnostics.set(name, error instanceof ProfileError ? error : new ProfileError("PROFILE_READ_ERROR", errorDetails(error).message, { cause: error }));
		}
	}
	return {
		profiles,
		diagnostics
	};
}
/** Discovery parses descriptions only: route and tool errors belong to spawn. */
function listLocalProfiles(directory) {
	return scan(directory, (name) => {
		const value = readDocument(directory, name);
		return {
			name,
			...typeof value.description === "string" ? { description: value.description } : {}
		};
	});
}
function listProfiles(directory) {
	const catalog = listLocalProfiles(directory);
	if (!catalog.profiles.has(generalPurpose.name) && !catalog.diagnostics.has(generalPurpose.name)) {
		const { name, description } = generalPurpose;
		catalog.profiles.set(name, {
			name,
			description
		});
	}
	return catalog;
}
function scanProfiles(directory) {
	return scan(directory, (name) => readProfile(directory, name));
}
export { MAX_PROFILE_BYTES, createLocalProfileDocument, ensureProfileDirectory, generalPurpose, hasGeneralPurposeOverride, listLocalProfiles, listProfiles, readAvailableProfile, readLocalProfileDocument, readProfile, replaceLocalProfileDocument, scanProfiles };

//# sourceMappingURL=profile-store.js.map