---
title: "Agency REST inventory"
type: "reference"
updated: "2026-11-09"
status: "guidance"
summary: "Static route registrations with method/permission references and runtime caveats."
sources: ["rest-routes", "rest-auth"]
repo_paths: ["modules"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Agency REST inventory

The table extracts literal `register_rest_route` calls from module entry files. Dynamic MCP namespace/route values are not included; inspect `modules/mcp/mcp.php` and its settings. AI registration may be conditional. Stored source does not mean the route is selected/enabled at runtime.

`commerce` registers its routes in `modules/commerce/lib/Rest.php`, outside the entry-file scope of this table. [[05-Services/commerce]] documents the catalogue, cart, wishlist, auth, account and checkout routes and their permission callbacks.

| Service | Namespace / route | Methods expression | Permission expression | Entry line |
|---|---|---|---|---|
| [[05-Services/ai-abilities]] | `agency/v1/ai/site-info` | `$read` | `$auth` | 305 |
| [[05-Services/ai-abilities]] | `agency/v1/ai/content-summary` | `$read` | `$auth` | 313 |
| [[05-Services/ai-abilities]] | `agency/v1/ai/search` | `$read` | `$auth` | 329 |
| [[05-Services/ai-abilities]] | `agency/v1/ai/post` | `$read` | `$auth` | 354 |
| [[05-Services/ai-abilities]] | `agency/v1/ai/drafts` | `\WP_REST_Server::CREATABLE` | `[$this, 'canWrite']` | 370 |
| [[05-Services/core]] | `agency/v1/health` | `\WP_REST_Server::READABLE` | `'__return_true'` | 50 |
| [[05-Services/core]] | `agency/v1/modules` | `\WP_REST_Server::READABLE` | `static fn (): bool => current_user_can('manage_options')` | 58 |
| [[05-Services/crm-webhooks]] | `agency/v1/webhooks/test` | `\WP_REST_Server::CREATABLE` | `static fn (): bool => current_user_can('manage_options')` | 91 |
| [[05-Services/diagnostics]] | `agency/v1/diagnostics` | `\WP_REST_Server::READABLE` | `static fn (): bool => current_user_can('manage_options')` | 68 |
| [[05-Services/forms]] | `agency/v1/forms/(?P<form>[a-z0-9_-]+)` | `\WP_REST_Server::CREATABLE` | `[$this, 'authorize']` | 66 |
| [[05-Services/headless]] | `agency/v1/menus` | `\WP_REST_Server::READABLE` | `'__return_true'` | 62 |
| [[05-Services/headless]] | `agency/v1/blocks` | `\WP_REST_Server::READABLE` | `[$this, 'canReadBlocks']` | 70 |

## Permission test expectations

- Health: anonymous success, non-sensitive payload.
- Modules/diagnostics/webhook test/MCP discovery: authorized administrator success and anonymous/underprivileged denial; inspector may be disabled by default.
- Forms: valid intended public token/nonce path; invalid/expired credential denial plus rate/field/spam checks. No public submission reads.
- AI: configured capability, per-post visibility, bounded result and optional write gates.
- Headless: public menu/content boundaries, private/draft/password-protected probes, CORS tested separately.

Use [[06-Integrations/REST Contracts]] and [[templates/Verification Record]]. These tests were not all performed during this documentation addition.

## Official sources

- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]

## Repository evidence

- [modules](<../../modules>)
