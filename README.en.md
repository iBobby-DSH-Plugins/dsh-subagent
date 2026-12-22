# Subagent Profiles

[简体中文](README.md) · English

Save a model, instructions and tool permissions as a named role the main agent can call.

DSH 0.3.0-rc.4 verified by source review, automated checks and isolated Web loading. Desktop testing on this version is pending.

Plugin Node.js range `>=24.9.0`

## Install and use

In DSH Desktop, open Plugins → Add plugin → Git repository and paste this URL. Quit and reopen DSH after installation.

```text
https://github.com/iBobby-DSH-Plugins/dsh-subagent.git
```

Choose a provider, model and reasoning level under Settings → Subagent profiles → general-purpose. Then try this request.

> Ask the general-purpose subagent to find the test entry point and explain how to run it.

![Model, reasoning level and instructions for the built-in role](https://raw.githubusercontent.com/iBobby-DSH-Plugins/dsh-subagent/main/docs/images/profile-editor.webp)

## How delegation changes

| Task | Native DSH 0.3.0-rc.4 | With profiles |
|---|---|---|
| Choose a worker | List models | List roles and descriptions |
| Delegate | Supply a task and model | Select a role and supply the task |
| Run and report | Managed by DSH | Still managed by DSH |

A local TOML profile overrides a built-in role with the same name. Resumed workers keep their original instructions and permissions. Tool filtering provides no filesystem isolation.

[Profile reference](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/docs/profiles.md) · [Setup skill](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/skills/dsh-subagent-profile/SKILL.md)

## Sources and licensing

Original changes by iBobby use [MITNC-1.0](LICENSE). [xie-tj/dsh-subagent](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/LICENSES/MIT-xie-tj.txt) retains Tony Xie’s MIT license. The ZCode general-purpose role text uses Apache-2.0. See [third-party notices](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/THIRD_PARTY_NOTICES.md).
