---
title: "AI Abilities service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Typed, permissioned site/content/search abilities for the WordPress Abilities API, with a guarded REST fallback for older WordPress versions."
sources: ["abilities"]
repo_paths: ["modules/ai-abilities/module.json", "modules/ai-abilities/README.md", "modules/ai-abilities/ai-abilities.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# AI Abilities service

## Responsibility and activation

Typed, permissioned site/content/search abilities for the WordPress Abilities API, with a guarded REST fallback for older WordPress versions.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show ai-abilities` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Register the Abilities API surface and the agency/v1/ai/* REST fallback. |
| `expose_site_info` | boolean | `true` |  | Register agency/site-info with site name, URL, locale, theme and published content counts. |
| `expose_content_summary` | boolean | `true` |  | Register agency/content-summary for title, excerpt, word count and status of a single post. |
| `expose_search` | boolean | `true` |  | Register agency/search-content for published-post search results. |
| `expose_post_reader` | boolean | `true` |  | Register agency/read-post with sanitized content and an explicit post-meta allowlist. |
| `required_capability` | string | `"edit_posts"` |  | Capability every ability and fallback REST route requires. Use manage_options for a tighter surface. |
| `rate_limit` | integer | `30` | minimum=1; maximum=300 | Maximum ability executions per rate window and client IP. |
| `rate_window` | integer | `60` | minimum=10 | Fixed window length for the rate limiter. |
| `max_results` | integer | `10` | minimum=1; maximum=50 | Hard cap on results returned by agency/search-content. |
| `allow_write` | boolean | `false` |  | Register one guarded agency/create-draft ability that can only create drafts, never publish. |

## Presets

- `readonly`: Read only; overrides `{"enabled": true, "expose_site_info": true, "expose_content_summary": true, "expose_search": true, "expose_post_reader": true, "allow_write": false}`.
- `assistant`: Assistant; overrides `{"allow_write": true, "rate_limit": 60, "max_results": 20}`.
- `admin`: Admin; overrides `{"allow_write": true, "required_capability": "manage_options", "rate_limit": 120, "max_results": 50}`.

## Cross-service consequences

Coordinate content visibility, meta allowlists, permissions, rate limits, and MCP. Optional draft writes remain a separate gate. See [[07-Agents/Abilities and MCP]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Try allowed/denied accounts, private/password-protected posts, bounded search, and draft-only creation when enabled. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Typed, permissioned abilities for the WordPress **Abilities API**, plus a guarded
REST mirror for WordPress versions that do not ship `wp_register_ability()` yet.

The block owns:

- registration of an `agency` ability category and four read abilities;
- one optional draft-creation ability;
- permission checks, rate limiting and per-post read checks;
- a fallback `agency/v1/ai/*` REST namespace with the same permission model;
- an admin notice when the Abilities API is unavailable.

It does not expose SQL, user records, options, secrets or arbitrary post meta.

## Ability schemas

All abilities use the `agency` category and the configured
`required_capability` in their permission callback.

### `agency/site-info`

Input: `{}` (object, no additional properties).

Output:

```json
{
  "name": "string",
  "description": "string",
  "url": "uri",
  "locale": "string",
  "timezone": "string",
  "theme": { "name": "string", "stylesheet": "string" },
  "woocommerce": "boolean",
  "counts": { "<public post type>": "integer" }
}
```

Only published counts are returned. No users, options or secrets.

### `agency/content-summary`

Input: `{ "post_id": integer }`.

Output: `{ id, type, title, excerpt, word_count, status, modified }`.

The post must be publicly viewable, or the current user must have
`read_post` for it.

### `agency/search-content`

Input: `{ "query": string, "post_type"?: string, "limit"?: integer }`.

Output: `{ query, count, items: [{ id, title, url, excerpt }] }`.

Search is limited to published, public, non-password-protected posts and is
capped by `max_results`.

### `agency/read-post`

Input: `{ "post_id": integer }`.

Output: `{ id, type, title, content, excerpt, status, url, meta }`.

`content` is shortcode-stripped and tag-stripped. `meta` is an object whose keys
come only from `apply_filters('agency_ai_meta_allowlist', [], $post)`. The
default allowlist is empty. Only scalar meta values are returned, always as
strings. Add specific keys in a small must-use plugin or theme-independent
integration file; never return all metadata.

### `agency/create-draft` (only when `allow_write` is true)

Input: `{ "title": string, "content"?: string, "excerpt"?: string, "post_type"?: string }`.

Output: `{ id, status: "draft", type, edit_url }`.

The status is forced to `draft`. There is no publish capability path, no status
input and no arbitrary meta input. The user must have the post type's
`edit_posts` capability in addition to the configured ability capability.

## Fallback REST routes

Registered only when the matching `expose_*` setting is on. All require the
configured capability and are rate-limited with the same buckets as the
abilities.

| Method | Route | Ability equivalent |
| --- | --- | --- |
| `GET` | `/wp-json/agency/v1/ai/site-info` | `agency/site-info` |
| `GET` | `/wp-json/agency/v1/ai/content-summary?post_id=` | `agency/content-summary` |
| `GET` | `/wp-json/agency/v1/ai/search?query=&post_type=&limit=` | `agency/search-content` |
| `GET` | `/wp-json/agency/v1/ai/post?post_id=` | `agency/read-post` |
| `POST` | `/wp-json/agency/v1/ai/drafts` | `agency/create-draft` |

The fallback is read-only unless `allow_write` is enabled. Authentication is
required; use an Application Password or a logged-in session.

## Hooks

| Hook | Type | Purpose |
| --- | --- | --- |
| `agency_ai_meta_allowlist` | filter | Return the exact post-meta keys `agency/read-post` may read. |
| `agency_ai_abilities_registered` | action | Runs after ability registration with this plugin instance. |
| `agency_log` | action | Receives rate-limit and registration diagnostics. |

## Security model

- Every ability and route checks `current_user_can(required_capability)`.
- Draft creation additionally checks the post type's `edit_posts` capability.
- Reads are constrained to publicly viewable posts or `read_post`.
- Search only returns published, public, non-password-protected content.
- No SQL is accepted or executed. No arbitrary meta, options, users, secrets or
  filesystem access is exposed.
- Rate limiting is transient-backed per client IP and ability bucket.
- The admin notice is shown only to `manage_options` users.

## Operational notes

1. Prefer WordPress 6.9+ with the Abilities API for MCP clients.
2. On older WordPress, use the REST fallback and keep `required_capability` at
   `edit_posts` or stricter.
3. Start with the `readonly` preset. Only enable `allow_write` for a dedicated
   editorial agent account.
4. Use a dedicated WordPress user with the minimum role and an Application
   Password; do not reuse an administrator's browser session.
5. Watch `agency_log` output in staging to confirm rate limits and denied reads.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `wp_abilities_api_categories_init` | 34 |
| `add_action` | `wp_abilities_api_init` | 35 |
| `add_action` | `init` | 36 |
| `add_action` | `rest_api_init` | 41 |
| `add_action` | `admin_notices` | 42 |

## Official sources

- [abilities](https://developer.wordpress.org/apis/abilities-api/) · [[90-Sources/abilities]]

## Repository evidence

- [modules/ai-abilities/module.json](<../../modules/ai-abilities/module.json>)
- [modules/ai-abilities/README.md](<../../modules/ai-abilities/README.md>)
- [modules/ai-abilities/ai-abilities.php](<../../modules/ai-abilities/ai-abilities.php>)
