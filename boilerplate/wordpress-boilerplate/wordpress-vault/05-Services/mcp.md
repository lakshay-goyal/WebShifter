---
title: "MCP Integration service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Defensive integration with the official WordPress MCP Adapter: discovery, status, allowlisting and auth guards without reimplementing MCP."
sources: ["mcp-adapter"]
repo_paths: ["modules/mcp/module.json", "modules/mcp/README.md", "modules/mcp/mcp.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# MCP Integration service

## Responsibility and activation

Defensive integration with the official WordPress MCP Adapter: discovery, status, allowlisting and auth guards without reimplementing MCP.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `false`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`, `ai-abilities`. WordPress plugin dependencies: `mcp-adapter`. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show mcp` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `false` |  | Enable MCP discovery, guards and admin status. The adapter plugin still has to be active. |
| `server_name` | string | `"agency"` |  | Public server name shown to MCP clients and on the status screen. |
| `expose_abilities` | array | `[]` |  | Allowlist of ability names. An empty list means every registered agency ability. |
| `require_auth` | boolean | `true` |  | Reject unauthenticated requests to the configured MCP endpoint before the adapter handles them. |
| `allowed_roles` | array | `["administrator", "editor"]` |  | WordPress roles allowed to use the MCP endpoint. Empty means manage_options only. |
| `transport` | string | `"http"` | enum=["http", "stdio"] | Documented transport preference. HTTP is used by the discovery endpoint; stdio is for local CLI agents. |
| `endpoint` | string | `"/wp-json/agency/v1/mcp"` |  | Public path of the MCP transport and read-only discovery route. |
| `announce` | boolean | `true` |  | Fire agency_mcp_announce with a non-sensitive status payload once the block initialises. |

## Presets

- `default`: Default; overrides `{}`.
- `readonly`: Read only; overrides `{"enabled": true, "require_auth": true, "allowed_roles": ["administrator"], "expose_abilities": ["agency/site-info", "agency/content-summary", "agency/search-content", "agency/read-post"], "announce": false}`.

## Cross-service consequences

Adapter dependency, discovery, allowlist, transport/auth, and Abilities selection are separate gates. Do not claim a working client from a status page. See [[07-Agents/Abilities and MCP]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Check adapter absent/present, allowed/denied users and roles, filtered abilities, real authenticated discovery/execution, and write gating. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Defensive integration with the official **WordPress MCP Adapter**. This block
does not implement MCP and does not invent adapter APIs. It detects the adapter,
guards the configured endpoint, publishes a read-only discovery payload and
shows an operator status screen.

The supported path is:

1. WordPress Abilities API abilities are registered by the `ai-abilities` block.
2. The official MCP Adapter projects registered abilities to MCP clients.
3. This block detects the adapter, applies a core-only auth/role guard to the
   configured endpoint and documents the allowlist.

If the adapter is missing, nothing is projected. The block stays enabled but
shows an admin notice with the install command.

## Requirements

- `core` (runtime helpers)
- `ai-abilities` (abilities to expose)
- WordPress.org plugin slug `mcp-adapter`

Install and activate the adapter with:

```bash
wp plugin install mcp-adapter --activate
```

The adapter is a developer-preview integration. Check its release notes before
using it against production content.

## Discovery endpoint

`GET /wp-json/agency/v1/mcp` (or the path derived from `endpoint`) requires
`manage_options` and returns:

```json
{
  "name": "agency",
  "adapter_present": true,
  "abilities": ["agency/site-info", "..."],
  "transport": "http",
  "endpoint": "https://example.test/wp-json/agency/v1/mcp",
  "require_auth": true,
  "allowed_roles": ["administrator", "editor"],
  "docs_url": "https://wordpress.org/plugins/mcp-adapter/",
  "generated_at": "2026-01-01T00:00:00+00:00"
}
```

No secrets, tokens, user data or adapter credentials are returned. The route is
read-only and GET-only; the adapter may register another method on the same path.

## Adapter detection

Detection is intentionally heuristic and guarded because adapter identifiers vary
between preview releases. The block checks, in order:

- constants `MCP_ADAPTER_VERSION`, `WP_MCP_ADAPTER_VERSION`;
- functions `wp_mcp_adapter_init`, `mcp_adapter_init`, `wp_mcp_adapter`;
- classes `MCP_Adapter`, `WP_MCP_Adapter`, `WP\MCP\Plugin`;
- active plugins whose slug is `mcp-adapter` (single site and multisite).

None of these checks call an adapter API. If the adapter changes its public
identifiers, update the list in `mcp.php`; do not assume a filter or class exists.

## Hooks

| Hook | Type | Purpose |
| --- | --- | --- |
| `agency_mcp_abilities` | filter | Allowlist or register the ability names surfaced in discovery. Receives the names and this plugin instance. |
| `agency_mcp_allowed_roles` | filter | Replace the role allowlist. |
| `agency_mcp_user_can_access` | filter | Final capability/role decision. Receives `(bool $allowed, WP_User $user, Plugin $plugin)`. Use this for a capability check such as `manage_options` or a custom `manage_agency_mcp` cap. |
| `agency_mcp_docs_url` | filter | Change the documentation link in discovery and the status screen. |
| `agency_mcp_announce` | action | Fires with the discovery payload when `announce` is on. |

The `rest_pre_dispatch` guard intercepts only the configured endpoint path. It
uses core WordPress authentication state, so Application Passwords work normally.
It does not replace the adapter's own authentication.

## Status screen

`Tools → MCP status` shows:

- whether the adapter was detected;
- server name, transport and endpoint;
- auth requirement and allowed roles;
- the current ability allowlist;
- the exact install command when the adapter is missing.

The same install command appears in an admin notice until the adapter is active.

## Security model

- **Application Passwords**: authenticate agents with a dedicated user and an
  Application Password over HTTPS. Never use an administrator's browser cookie
  or embed credentials in a front-end bundle.
- **Dedicated agent user**: create a user whose only role is the smallest role
  that can do the job. Do not share one account across agents.
- **Least privilege**: start with the `readonly` preset, `require_auth: true`
  and `allowed_roles: ["administrator"]` or a purpose-built role. Add write
  abilities only after an explicit review.
- **Read-only first**: enable `agency/create-draft` in `ai-abilities` separately;
  it still cannot publish.
- **Audit**: route `agency_log` to your log sink and review MCP endpoint access,
  ability calls and draft creation. Keep WordPress, the adapter and abilities
  blocks patched.
- **Woo MCP is a developer preview**: do not expose order, customer or payment
  data without a separate threat model, scoped credentials and explicit client
  approval.
- The discovery payload is non-sensitive and still requires `manage_options`.
- This block never stores or transmits adapter secrets.

## Operational notes

- Verify the adapter is active before debugging client configuration; the status
  screen is the quickest check.
- For `stdio`, run the adapter locally under a dedicated OS user and keep the
  WordPress site behind HTTPS. The HTTP discovery route remains available.
- If a client sees no abilities, check `ai-abilities` is enabled, the
  `wp_register_ability` function exists, and the allowlist names match exactly.
- Adapter filter names may change between preview releases. Wire operator
  policy through this block's documented filters or the adapter's own documented
  extension points, not through guessed names.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `plugins_loaded` | 35 |
| `add_action` | `init` | 36 |
| `add_action` | `rest_api_init` | 48 |
| `add_filter` | `rest_pre_dispatch` | 49 |
| `add_action` | `admin_menu` | 50 |
| `add_action` | `admin_notices` | 51 |

## Official sources

- [mcp-adapter](https://github.com/WordPress/mcp-adapter) · [[90-Sources/mcp-adapter]]

## Repository evidence

- [modules/mcp/module.json](<../../modules/mcp/module.json>)
- [modules/mcp/README.md](<../../modules/mcp/README.md>)
- [modules/mcp/mcp.php](<../../modules/mcp/mcp.php>)
