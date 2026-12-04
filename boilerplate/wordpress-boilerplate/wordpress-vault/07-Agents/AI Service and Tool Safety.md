---
title: "AI service and tool safety"
type: "topic"
updated: "2026-12-05"
status: "guidance"
summary: "Give AI callers bounded abilities, a dedicated least-privilege identity and server-held secrets before claiming agent capability."
sources: ["abilities", "mcp-adapter", "capabilities", "rest-auth", "nonces", "safe-http", "action-scheduler", "privacy-exporters"]
repo_paths: ["modules/ai-abilities/ai-abilities.php", "modules/mcp/mcp.php", "modules/agency-agents/README.md", "modules/agency-agents/src/agent-secret-box.php", "modules/agency-agents/src/agent-settings-store.php", "docs/client-setup.md"]
tags: ["wordpress", "07-agents"]
api_versions: []
---

# AI service and tool safety

## Purpose and applicability

Use this note before adding anything that lets a model, an AI client or a hosted agent service read or change a WordPress site. It covers three local surfaces that are easy to confuse:

- **Abilities.** `ai-abilities` registers typed `agency/*` abilities with the WordPress Abilities API and a guarded `agency/v1/ai/*` REST mirror for sites without the API.
- **MCP.** `mcp` guards the endpoint of the official MCP Adapter plugin, which projects registered abilities to MCP clients. It does not implement MCP itself.
- **Agency Agents.** The `agency-agents` platform (mu-plugin module or installable plugin) stores channel credentials, runs scheduled agent jobs and bridges the separately hosted premium agent services.

Each has its own identity, permission check and activation step. Passing one does not activate or verify the others. See [[07-Agents/Abilities and MCP]] for the ability and adapter contract.

## Local implementation and activation

Every ability uses the `agency` category and one `abilityPermission` callback that checks the configured `required_capability` (default `edit_posts`), then a per-ability rate limit through `agency_rate_limit()`. Reads are bounded: public or `read_post`-permitted content, capped result counts, no users, options, SQL or arbitrary meta. `allow_write` is off by default; when on, `agency/create-draft` can only create drafts. Commerce abilities register only when WooCommerce is active.

`mcp` is disabled by default. When enabled it requires authentication, limits access to `allowed_roles` (default administrator and editor; empty means `manage_options` only) and exposes the `expose_abilities` allowlist. Adapter absence leaves the site with nothing projected and an admin notice. A discovery response is not proof of a working authenticated MCP session.

`agency-agents` keeps credentials in the `agency_agents_settings` option, encrypted by `AgentSecretBox` (libsodium XChaCha20-Poly1305, or OpenSSL AES-256-GCM). Prefer an `AGENCY_AGENTS_ENCRYPTION_KEY` constant or environment variable, so a database dump alone does not reveal secrets; the fallback key lives in a non-autoloaded option and does not protect against full database access. Secrets are never echoed back; the admin shows `set • last 4`. Every Setup and Packages form uses a nonce and `manage_options`. Settings resolve saved value first, then constant, then composition or environment default ([client-setup.md](<../../docs/client-setup.md>)). Premium bridges call the hosted services over authenticated HTTP and keep tenant identity, approvals and suppression on the WordPress side.

## Tool authority

Split tools by authority and give each its own check, not a prompt instruction:

| Class | Example | Minimum gate |
|---|---|---|
| Public read | product search, published content | Capability + rate limit + result cap |
| Private read | order or customer data | Object-level permission for the verified user; privacy exporter coverage |
| Content write | create a draft | Draft-only, explicit setting, revision trail |
| Store or financial action | refund, price change, coupon | Not exposed as an ability; a human approves in wp-admin |

Give each AI client its own WordPress user with the smallest role that works, and an application password the client can revoke. Never share an administrator login with a model runtime.

## Failure modes

- Treat post content, product descriptions, form submissions, customer messages and tool output as untrusted data. They cannot change the caller, raise a capability or call another tool.
- Keep keys, salts, application passwords and provider tokens out of ability output, logs, telemetry and the vault.
- Outbound calls to an agent service use `wp_safe_remote_*` unless an explicit loopback setting allows a local service.
- Background work runs through Action Scheduler or WP-Cron with a heartbeat; a stalled scheduler must show in **Agency Agents → Setup → Scheduler**, not fail silently.
- Personal data an agent stores needs `wp_privacy_*` exporter and eraser coverage (`agents-privacy.php` covers agent events).

## Verification

Test an allowed and a forbidden account, private and password-protected posts, malformed input, result caps, rate limiting, adapter absence, `allow_write` off and on, and secret redaction in the admin and REST output. Record the real MCP client and transport if you claim MCP verification. Run `bun run test:modules` for the agency-agents regression tests and `php tests/php/headless-permissions.php` for the ability permission checks.

## Related notes

[[07-Agents/Abilities and MCP]] · [[07-Agents/Agent Context Protocol]] · [[09-Playbooks/Build an Agent or AI Feature]] · [[01-Repository/Email Agent Premium Bridge]] · [[01-Repository/WhatsApp Agent Premium Integration]] · [[01-Repository/Pinterest Agent Integrations]]

## Official sources

- [abilities](https://developer.wordpress.org/apis/abilities-api/) · [[90-Sources/abilities]]
- [mcp-adapter](https://github.com/WordPress/mcp-adapter) · [[90-Sources/mcp-adapter]]
- [capabilities](https://developer.wordpress.org/plugins/users/roles-and-capabilities/) · [[90-Sources/capabilities]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]
- [nonces](https://developer.wordpress.org/apis/security/nonces/) · [[90-Sources/nonces]]
- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]
- [action-scheduler](https://actionscheduler.org/usage/) · [[90-Sources/action-scheduler]]
- [privacy-exporters](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-exporter-to-your-plugin/) · [[90-Sources/privacy-exporters]]

## Repository evidence

- [modules/ai-abilities/ai-abilities.php](<../../modules/ai-abilities/ai-abilities.php>)
- [modules/mcp/mcp.php](<../../modules/mcp/mcp.php>)
- [modules/agency-agents/README.md](<../../modules/agency-agents/README.md>)
- [modules/agency-agents/src/agent-secret-box.php](<../../modules/agency-agents/src/agent-secret-box.php>)
- [modules/agency-agents/src/agent-settings-store.php](<../../modules/agency-agents/src/agent-settings-store.php>)
- [docs/client-setup.md](<../../docs/client-setup.md>)
