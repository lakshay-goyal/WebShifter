---
title: "Build an agent or AI feature"
type: "playbook"
updated: "2026-12-05"
status: "guidance"
summary: "Pick abilities, MCP or an Agency Agents channel, then enforce authority, secrets and scheduling in WordPress code."
sources: ["abilities", "mcp-adapter", "capabilities", "rest-auth", "nonces", "safe-http", "action-scheduler", "privacy-exporters"]
repo_paths: ["modules/ai-abilities", "modules/mcp", "modules/agency-agents", "docs/client-setup.md", "docs/activation.md"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Build an agent or AI feature

## Choose the surface

- **An AI client should read or draft site content.** Add an ability to `ai-abilities`. It is exposed through the Abilities API, the guarded REST mirror and, when the client selects it, the MCP Adapter through `mcp`.
- **The client's team works with an agent from wp-admin (email, WhatsApp, Pinterest).** Extend the channel module and the `agency-agents` platform: setup step, encrypted settings, packages, dashboard and telemetry.
- **A model runs on a separate service.** Follow the premium bridge pattern ([[01-Repository/Email Agent Premium Bridge]]): WordPress owns identity, consent, approvals and schedules; the service gets a signed, minimal feed.

These are different systems with different identities. Read [[07-Agents/AI Service and Tool Safety]] before choosing.

## Define authority

Write a tool table before code: each operation, its input and output schema, the capability or object permission it needs, whether it writes, its rate limit and result cap, and who approves it. Keep refunds, price changes and other store or financial actions out of abilities; a person approves them in wp-admin. Do not add a setting the code never reads (see [[09-Playbooks/Change a Service Block]]).

## Implement

1. **Ability.** Register it on `wp_abilities_api_init` with `wp_register_ability()`, the `agency` category, strict input and output schemas, and the shared permission callback. Add the matching REST mirror route with a real `permission_callback` ([[09-Playbooks/Build a REST Route]]). Gate it behind an `expose_*` or `allow_*` setting in `module.json` and the README table.
2. **MCP.** Add the ability name to the `mcp` presets only if it is safe for every role in `allowed_roles`. Keep `require_auth` on.
3. **Agent channel.** Add Setup fields through the settings store so secrets are encrypted and shown as `set • last 4`. Every form uses a nonce and `current_user_can('manage_options')`. Run jobs through Action Scheduler or WP-Cron and write a heartbeat. Record events through the telemetry contract and cover stored personal data with `wp_privacy_*` exporters and erasers.
4. **Outbound calls.** Use `wp_safe_remote_*`, a timeout, and an explicit loopback setting for local services. Keep provider keys on the server; never in theme JavaScript or a mobile bundle.
5. **Untrusted input.** Treat post content, product data, customer messages and tool output as data. Escape on output (`esc_html`, `esc_attr`, `esc_url`, `wp_kses_post`).

## Activate

Activation is a client step: licences, provider accounts, the adapter plugin, real cron and **Agency Agents → Setup**. Follow [activation.md](<../../docs/activation.md>) and [client-setup.md](<../../docs/client-setup.md>). Selecting a module is not activation.

## Verify

Add a standalone `modules/<id>/tests/*-tests.php` regression (plain PHP, exits non-zero on failure) and run `bun run test:modules`. Test allowed and forbidden users, private content, malformed input, result caps, rate limits, adapter absence, write settings off and on, secret redaction, scheduler stall, duplicate jobs and provider outage. Record the real client and transport for any MCP claim. File durable findings in the vault; never store secrets or customer transcripts in it.

## Related notes

[[07-Agents/AI Service and Tool Safety]] · [[07-Agents/Abilities and MCP]] · [[09-Playbooks/Integrate an External Service]] · [[09-Playbooks/Build a REST Route]] · [[01-Repository/WhatsApp Agent Premium Integration]] · [[01-Repository/Pinterest Agent Integrations]]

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

- [modules/ai-abilities](<../../modules/ai-abilities>)
- [modules/mcp](<../../modules/mcp>)
- [modules/agency-agents](<../../modules/agency-agents>)
- [docs/client-setup.md](<../../docs/client-setup.md>)
- [docs/activation.md](<../../docs/activation.md>)
