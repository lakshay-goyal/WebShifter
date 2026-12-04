# MCP Integration block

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

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable discovery, guards and the status screen. |
| `server_name` | string | `agency` | Public server name shown to clients. |
| `expose_abilities` | array | `[]` | Ability allowlist. Empty means every registered `agency/*` ability. |
| `require_auth` | boolean | `true` | Reject unauthenticated requests to the configured endpoint. |
| `allowed_roles` | array | `["administrator","editor"]` | Roles allowed to use the endpoint. Empty means `manage_options` only. |
| `transport` | enum | `http` | Documented transport: `http` or `stdio`. |
| `endpoint` | string | `/wp-json/agency/v1/mcp` | MCP transport path and read-only discovery route. |
| `announce` | boolean | `true` | Fire `agency_mcp_announce` with a non-sensitive payload. |

## Presets

| Preset | Behaviour |
| --- | --- |
| `default` | Disabled, administrator/editor access, all registered agency abilities. |
| `readonly` | Enabled, administrator-only, only `agency/site-info`, `agency/content-summary`, `agency/search-content`, `agency/read-post`, `agency/search-products`, `agency/get-product`, no announcement. |

The two product tools are read-only and exist only when WooCommerce is active.
No cart, checkout or payment tools are exposed.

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
