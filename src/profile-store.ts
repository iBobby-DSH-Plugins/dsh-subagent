import type { Catalog, Profile, ProfileRoute, ProfileSummary } from './profile-core.js';
import { createHash, randomUUID } from 'node:crypto';
import { constants, readdirSync, openSync, fstatSync, fchmodSync, closeSync, readFileSync, writeFileSync, mkdirSync, renameSync, linkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import toml from '@iarna/toml';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { PROFILE_FIELDS, PROFILE_NAME, ProfileError, errorDetails, validateProfile } from './profile-core.js';

// Role text from ZCode (Apache-2.0); see docs/profiles.md for source and license.
export const generalPurpose = Object.freeze({
  name: 'general-purpose',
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
    "- NEVER proactively create documentation files (*.md) or README files. Only create documentation files if explicitly requested.",
  ].join('\n'),
});

export function ensureProfileDirectory(directory: string) {
  mkdirSync(directory, { recursive: true });
}

export const MAX_PROFILE_BYTES = 256 * 1024;

function readSource(directory: string, name: string) {
  if (!PROFILE_NAME.test(name)) throw new ProfileError('INVALID_PROFILE_NAME', 'invalid profile name: ' + name);
  let fd: number | undefined;
  try {
    fd = openSync(join(directory, name + '.toml'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new ProfileError('INVALID_PROFILE_FILE', name + ': expected a regular TOML file');
    if (stat.size > MAX_PROFILE_BYTES) throw new ProfileError('PROFILE_TOO_LARGE', name + ': exceeds 256 KiB');
    const source = readFileSync(fd);
    if (source.length > MAX_PROFILE_BYTES) throw new ProfileError('PROFILE_TOO_LARGE', name + ': exceeds 256 KiB');
    return { source, stat };
  } catch (error) {
    if (error instanceof ProfileError) throw error;
    const code = errorDetails(error).code;
    if (code === 'ENOENT') throw new ProfileError('PROFILE_NOT_FOUND', 'unknown profile: ' + name, { cause: error });
    if (code === 'ELOOP') throw new ProfileError('INVALID_PROFILE_FILE', name + ': symlinks are not supported', { cause: error });
    throw new ProfileError('PROFILE_READ_ERROR', name + ': ' + errorDetails(error).message, { cause: error });
  } finally { if (fd !== undefined) closeSync(fd); }
}

function parseSource(name: string, source: string) {
  try { return toml.parse(source); }
  catch (error) { throw new ProfileError('TOML_PARSE_ERROR', name + ': ' + errorDetails(error).message, { cause: error }); }
}

function readDocument(directory: string, name: string) {
  return parseSource(name, readSource(directory, name).source.toString('utf8'));
}

function revision(source: Buffer) {
  return createHash('sha256').update(source).digest('hex');
}

function localDocument(name: string, source: Buffer) {
  const text = source.toString('utf8');
  if (!Buffer.from(text).equals(source)) throw new ProfileError('INVALID_PROFILE_FILE', name + ': expected UTF-8 TOML');
  const input: Record<string, unknown> = parseSource(name, text);
  const unsupported = Object.keys(input).filter(key => !PROFILE_FIELDS.has(key));
  if (unsupported.length) throw new ProfileError('UNSUPPORTED_FIELD', name + ': unsupported fields ' + unsupported.join(', '));
  return { text, input };
}

function profileFields({ name: _, tool_whitelist, tool_blacklist, ...fields }: Profile) {
  return {
    ...fields,
    ...(tool_whitelist === undefined ? {} : { tool_whitelist: [...tool_whitelist] }),
    ...(tool_blacklist === undefined ? {} : { tool_blacklist: [...tool_blacklist] }),
  };
}

export function readLocalProfileDocument(directory: string, name: string) {
  const { source } = readSource(directory, name);
  const { input } = localDocument(name, source);
  try { return { fields: profileFields(validateProfile(name, input)), revision: revision(source) }; }
  catch (error) {
    const text = (key: string) => typeof input[key] === 'string' ? input[key] : undefined;
    const list = (key: string) => Array.isArray(input[key])
      ? input[key].filter((value: unknown): value is string => typeof value === 'string') : undefined;
    return { revision: revision(source), diagnostic: errorDetails(error).message, fields: {
      provider: text('provider') ?? '', model: text('model') ?? '', reasoning_effort: text('reasoning_effort') ?? '',
      description: text('description'), developer_instruction: text('developer_instruction'),
      tool_whitelist: list('tool_whitelist'), tool_blacklist: list('tool_blacklist'),
    } };
  }
}

/** Update value ranges without reformatting unrelated fields or comments. */
function updateProfileText(name: string, content: string, before: Record<string, unknown>, fields: ReturnType<typeof profileFields>) {
  const nodes = parseTOML(content).body[0].body;
  const pending = new Map<string, string | string[] | undefined>(Object.entries(fields));
  const edits: { start: number; end: number; text: string }[] = [];
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const encode = (value: string | string[]) => toml.stringify.value(value).replace(/\r?\n/g, newline);
  for (const node of nodes) {
    if (node.type !== 'TOMLKeyValue' || node.key.keys.length !== 1) {
      throw new ProfileError('UNSUPPORTED_FIELD', name + ': expected top-level profile fields');
    }
    const key = getStaticTOMLValue(node.key.keys[0]);
    const value = pending.get(key);
    pending.delete(key);
    const previous = before[key];
    if (previous === value || Array.isArray(previous) && Array.isArray(value) &&
        previous.length === value.length && previous.every((item, index) => item === value[index])) continue;
    const [start, end] = value === undefined ? node.range : node.value.range;
    edits.push({ start, end, text: value === undefined ? '' : encode(value) });
  }
  let updated = content;
  for (const { start, end, text } of edits.reverse()) updated = updated.slice(0, start) + text + updated.slice(end);
  for (const [key, value] of pending) {
    if (value === undefined) continue;
    if (updated && !updated.endsWith('\n')) updated += newline;
    updated += key + ' = ' + encode(value) + newline;
  }
  return updated;
}

function writeProfileAtomically(directory: string, name: string, bytes: Buffer, publish: (temporary: string, target: string) => void, mode = 0o600) {
  if (bytes.length > MAX_PROFILE_BYTES) throw new ProfileError('PROFILE_TOO_LARGE', name + ': exceeds 256 KiB');
  const temporary = join(directory, '.' + randomUUID() + '.profile-edit');
  const fd = openSync(temporary, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, bytes);
      fchmodSync(fd, mode);
    } finally { closeSync(fd); }
    publish(temporary, join(directory, name + '.toml'));
  } finally {
    try { unlinkSync(temporary); }
    catch (error) { if (errorDetails(error).code !== 'ENOENT') throw error; }
  }
}

export function replaceLocalProfileDocument(directory: string, name: string, input: unknown, expected: string) {
  const fields = profileFields(validateProfile(name, input));
  const current = readSource(directory, name);
  const changed = () => new ProfileError('PROFILE_FILE_CHANGED', name + '.toml changed on disk. Reload the file before saving.');
  if (revision(current.source) !== expected) throw changed();
  const original = localDocument(name, current.source);
  const source = updateProfileText(name, original.text, original.input, fields);
  const bytes = Buffer.from(source);
  validateProfile(name, parseSource(name, source));
  if (!bytes.equals(current.source)) writeProfileAtomically(directory, name, bytes, (temporary, target) => {
    const latest = readSource(directory, name);
    if (latest.stat.ino !== current.stat.ino || latest.stat.dev !== current.stat.dev ||
        latest.stat.mode !== current.stat.mode || !latest.source.equals(current.source)) throw changed();
    renameSync(temporary, target);
  }, current.stat.mode & 0o777);
  return { fields, revision: revision(bytes) };
}

export function createLocalProfileDocument(directory: string, name: string, input: unknown) {
  const fields = profileFields(validateProfile(name, input));
  const bytes = Buffer.from(toml.stringify(fields));
  writeProfileAtomically(directory, name, bytes, (temporary, target) => {
    try { linkSync(temporary, target); }
    catch (error) {
      if (errorDetails(error).code === 'EEXIST') throw new ProfileError('PROFILE_ALREADY_EXISTS', name + '.toml already exists');
      throw error;
    }
  });
  return { fields, revision: revision(bytes) };
}

/** Read only the selected file, afresh, for each spawn. */
export function readProfile(directory: string, name: string): Profile {
  return validateProfile(name, readDocument(directory, name));
}

export function readAvailableProfile(directory: string, name: string, getRoute: () => ProfileRoute | undefined): Profile {
  try { return readProfile(directory, name); }
  catch (error) {
    if (name !== generalPurpose.name || !(error instanceof ProfileError) || error.code !== 'PROFILE_NOT_FOUND') throw error;
    const route = getRoute();
    if (!route) throw new ProfileError('GENERAL_PURPOSE_NOT_CONFIGURED',
      'Set a provider, model and reasoning effort in Settings → Subagent profiles → general-purpose.');
    return { ...generalPurpose, ...route };
  }
}

export function hasGeneralPurposeOverride(directory: string) {
  try { readProfile(directory, generalPurpose.name); }
  catch (error) {
    if (error instanceof ProfileError && error.code === 'PROFILE_NOT_FOUND') return false;
  }
  return true;
}

function scan<P>(directory: string, read: (name: string) => P): Catalog<P> {
  const profiles = new Map<string, P>();
  const diagnostics = new Map<string, ProfileError>();
  let entries;
  try { entries = readdirSync(directory).filter(name => name.endsWith('.toml')).sort(); }
  catch (error) { throw new ProfileError('PROFILE_DIRECTORY_UNAVAILABLE', errorDetails(error).message, { cause: error }); }
  for (const entry of entries) {
    const name = entry.slice(0, -5);
    try { profiles.set(name, read(name)); }
    catch (error) { diagnostics.set(name, error instanceof ProfileError ? error
      : new ProfileError('PROFILE_READ_ERROR', errorDetails(error).message, { cause: error })); }
  }
  return { profiles, diagnostics };
}

/** Discovery parses descriptions only: route and tool errors belong to spawn. */
export function listLocalProfiles(directory: string): Catalog<ProfileSummary> {
  return scan(directory, name => {
    const value = readDocument(directory, name);
    return { name, ...(typeof value.description === 'string' ? { description: value.description } : {}) };
  });
}

export function listProfiles(directory: string): Catalog<ProfileSummary> {
  const catalog = listLocalProfiles(directory);
  if (!catalog.profiles.has(generalPurpose.name) && !catalog.diagnostics.has(generalPurpose.name)) {
    const { name, description } = generalPurpose;
    catalog.profiles.set(name, { name, description });
  }
  return catalog;
}

export function scanProfiles(directory: string): Catalog {
  return scan(directory, name => readProfile(directory, name));
}
