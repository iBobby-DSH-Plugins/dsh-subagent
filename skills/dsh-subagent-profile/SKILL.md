# Create and verify a DSH subagent profile

Use an existing profile if it meets the task's model, role and tool
requirements. The built-in `general-purpose` profile requires a saved provider,
model and reasoning effort under **Settings → Subagent profiles**. Ask the user
to configure it there if it is suitable and has no saved route. Create a profile
when the task needs a new role and its scope includes changing DSH profiles.
Creating a profile changes the active DSH home's configuration and makes the
role available to other chats that use that home.

## Create the TOML file

1. Call `list_subagent_profiles()` to check existing names and roles. Resolve
   the active DSH home from `DSH_HOME` (normally `~/.dsh` on macOS and Linux
   when unset). Write the profile to `<DSH_HOME>/agents/<name>.toml`. The
   filename stem is the profile name and must match `[a-z][a-z0-9_-]{0,63}`.
   Check the target before writing and preserve existing profiles unless the
   user asked to update one. Use a regular file.
2. Use the exact registered provider ID, model ID and a reasoning effort
   supported by that route. Get them from a known working local profile, the
   host model picker or the user. Do not infer IDs from display names or copy
   credentials. If the route cannot be determined, ask for it.
3. Put reusable role instructions in `developer_instruction` and keep the
   `description` short. Supply the work for each dispatch separately in its
   `prompt`. Give the child only the inherited tools its role requires. Omit
   unused optional fields. The following example needs the three route
   placeholders replaced before writing.

```toml
provider = "registered-provider-id"
model = "exact-model-id"
reasoning_effort = "supported-effort-id"
description = "Read-only code exploration"
developer_instruction = "Inspect only the assigned scope and report file and line evidence."
tool_whitelist = ["read", "glob", "grep"]
```

Only `provider`, `model` and `reasoning_effort` are required. The other
supported fields are `description`, `developer_instruction`, `tool_whitelist`
and `tool_blacklist`. Tool lists accept exact names and `*` patterns that match
tool names. They filter available tools and provide no filesystem sandbox.
`send_message` stays available, as does native structured output when a task
requests it. Avoid `bash` and write tools for read-only roles.

## Verify discovery and activation

1. Call `list_subagent_profiles()` again. Confirm the requested name and
   description appear without a diagnostic for that profile. Listing verifies
   discovery and TOML parsing only. It does not validate all fields, the model
   route, the effort or tool availability.
2. If a real dispatch is authorized, use the first assigned task or a harmless
   smoke test. For a smoke test call `subagent` with the exact profile name and
   a self-contained prompt such as
   `Reply exactly PROFILE_OK without calling any tools or changing files.` The
   returned ID confirms activation. Wait for DSH's native completion
   notification and check the actual result before reporting success. If live
   dispatch is out of scope, report discovery as the only check completed.
3. On spawn failure, report the returned diagnostic and correct the specific
   problem if authorized. Check the active home and filename for a missing
   profile, supported fields for a schema error, exact provider/model/effort for
   a route error, and the parent tool set for an unavailable tool. Preserve the
   failed result and keep the requested model and permissions unless the user
   directs a change.

New spawns reread the selected TOML. Existing children retain their original
route and policy.
