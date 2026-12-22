# 子智能体配置

简体中文 · [English](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/README.en.md)

把模型、职责和工具权限保存为角色，让主 Agent 按名称分派任务。

已验证 DSH 0.3.0-rc.4 的源码、自动化检查及隔离 Web 加载，尚未在该版 Desktop 实测。

插件声明的 Node.js 版本范围 `>=24.9.0`

## 安装与使用

在 DSH Desktop 的「插件 → 添加插件 → Git 仓库」中粘贴以下地址，安装后完全退出并重新打开 DSH。

```text
https://github.com/iBobby-DSH-Plugins/dsh-subagent.git
```

在「设置 → 子代理 Profiles → general-purpose」选择供应商、模型和推理强度，然后试试这条消息。

> 请用 general-purpose 子代理查找项目的测试入口，告诉我怎么运行。

![内置角色的模型、推理强度与系统提示词](https://raw.githubusercontent.com/iBobby-DSH-Plugins/dsh-subagent/main/docs/images/profile-editor.webp)

## 如何分工？

| 操作 | DSH 原生 0.3.0-rc.4 | 本插件 |
|---|---|---|
| 选择子代理 | 查看可用模型 | 查看角色名称和描述 |
| 分派工作 | 指定任务与模型 | 选择角色，补充具体任务 |
| 执行与回传 | 由 DSH 管理 | 仍由 DSH 管理 |

本地同名 TOML 优先。已有子代理续接时沿用启动时的角色和权限。工具过滤不提供文件系统隔离。

[角色配置与限制](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/docs/profiles.md) · [配置助手](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/skills/dsh-subagent-profile/SKILL.md)

## 来源与许可

iBobby 的原创修改采用 [MITNC-1.0](LICENSE)。[xie-tj/dsh-subagent](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/LICENSES/MIT-xie-tj.txt) 保留 Tony Xie 的 MIT 许可。ZCode 通用角色文本采用 Apache-2.0。详见[第三方声明](https://github.com/iBobby-DSH-Plugins/dsh-subagent/blob/main/THIRD_PARTY_NOTICES.md)。
