# Repository workflow skills

Six skills live in `.agents/skills/ss-<workflow>/SKILL.md`: find-component, build-page, add-component, modify-theme, validate-ui and adapt-platform. Their descriptions define distinct activation scopes; their bodies route to shared tools and contracts.

Codex discovers repository skills through `.agents/skills` from the working directory toward the repository root. Start a Codex session in this repository and inspect `/skills`, or invoke `$ss-find-component` explicitly. New skills are normally detected automatically; restart the session if they do not appear. Creating files does not prove that a running client has activated them. This task validates their local structure, not a fresh session's runtime activation. No global Codex configuration is changed. [Official Codex skills documentation](https://learn.chatgpt.com/docs/build-skills).

[Context stages](Agent%20Context%20Loading%20-%20Workflow.md) remains the shared policy. Runtimes that do not support Codex skill discovery can use those CLI commands directly. Missing platform/version/surface or ambiguous IDs remain explicit unresolved inputs.
