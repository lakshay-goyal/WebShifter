---
title: "CDN & Cache Purging service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Edge cache integration: Cloudflare/Fastly/custom purges on content changes, extra response headers and a preview cache-bypass cookie."
sources: ["optimization"]
repo_paths: ["modules/cdn/module.json", "modules/cdn/README.md", "modules/cdn/cdn.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# CDN & Cache Purging service

## Responsibility and activation

Edge cache integration: Cloudflare/Fastly/custom purges on content changes, extra response headers and a preview cache-bypass cookie.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `false`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show cdn` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `false` |  | Enable purge triggers, response headers and cache-bypass handling. |
| `provider` | string | `"none"` | enum=["none", "cloudflare", "fastly", "custom"] | Purge API to call. Use none when purging is handled at the edge or by another plugin. |
| `zone_id` | string | `""` |  | Cloudflare zone ID, or Fastly service ID for surrogate-key and purge-all requests. |
| `api_token` | string | `""` | env="AGENCY_CDN_API_TOKEN"; sensitive=true | Cloudflare API token or Fastly API key. Read with agency_setting() so AGENCY_CDN_API_TOKEN overrides it. Never printed or logged. |
| `purge_on_post_save` | boolean | `true` |  | Purge the post URL, home URL and post-type archive when a published public post is saved. |
| `purge_on_comment` | boolean | `false` |  | Purge the commented post when a comment becomes approved. |
| `purge_on_plugin_update` | boolean | `false` |  | Request a full cache purge after plugin, theme or core updates. |
| `custom_purge_url` | string | `""` |  | Endpoint receiving a JSON POST for the custom provider. It should accept urls, tags and purge_everything. |
| `cache_bypass_cookie` | string | `"agency_bypass"` |  | Cookie name that marks a request as uncacheable. The edge must be configured to honour it; the block also sends no-store headers. |
| `headers` | object | `{}` |  | Map of header name to value added to origin responses. Protected transport headers and Set-Cookie are ignored. |

## Presets

- `default`: Default; overrides `{}`.
- `cloudflare`: Cloudflare; overrides `{"provider": "cloudflare", "purge_on_post_save": true, "purge_on_comment": true, "purge_on_plugin_update": true}`.

## Cross-service consequences

Coordinate public-cache rules, bypass cookies, provider keys, cron, and tag vocabulary. Origin headers do not provision edge configuration. See [[08-Operations/Cache Policy]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Warm cache, save/unpublish content, execute purge work, inspect actual provider result and private-cookie bypass. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Queues edge-cache purges for Cloudflare, Fastly or a custom endpoint, adds
response headers and provides a preview cache-bypass cookie. Purge work runs in
WP-Cron/Action Scheduler so saving a post never waits on a remote API.

Disabled by default.

## Provider setup

### Cloudflare

1. Create an API token with **Zone → Cache Purge → Purge** permission for the
   zone. A narrower token is better than a global API key.
2. Put the zone ID in `zone_id`.
3. Put the token in `api_token` or, preferably, set
   `AGENCY_CDN_API_TOKEN` in the environment. `agency_setting()` gives the env
   value priority.
4. URL purges use `POST /client/v4/zones/{zone}/purge_cache` with `files`.
   Tag purges (`tags`) are used only when no URLs are queued and require a
   Cloudflare plan with cache tags. Full purge uses `purge_everything`.

### Fastly

1. Create an API token with purge access for the service.
2. Set `zone_id` to the **Fastly service ID**.
3. Set `api_token` / `AGENCY_CDN_API_TOKEN`.
4. With a service ID, tag purges use
   `POST /service/{service}/purge/{surrogate_key}` and full purge uses
   `/purge_all`. Without a service ID, URL purges send `PURGE` with the
   `Fastly-Key` header. Your Fastly service must allow the purge method and use
   the surrogate keys you configure.

### Custom

`custom_purge_url` receives:

```json
{
  "site": "https://example.test/",
  "urls": ["https://example.test/about/"],
  "tags": ["post-42", "post-type-page"],
  "purge_everything": false
}
```

Headers: `Content-Type: application/json`, a `User-Agent`, and
`Authorization: Bearer <api_token>` when a token is configured. A token is only
sent to an HTTPS endpoint; an HTTP custom endpoint with a token is skipped. Make
the endpoint idempotent and return 2xx on success.

## Purge triggers

- **Post save** (`save_post`, priority 20): only published, public post types.
  Revisions, autosaves and non-public types are skipped. Queues the permalink,
  home URL, post-type archive and tags `post-{ID}`, `post-type-{type}`.
- **Comment approval** (`transition_comment_status` → `approved`): queues the
  post permalink, home URL and `post-{ID}`, `comment-{ID}` tags.
- **Updates** (`upgrader_process_complete`): plugin, theme or core updates queue
  a full purge when enabled. Installs and translation-only updates are ignored.
- Everything is scheduled through `wp_schedule_single_event()` (or
  `as_schedule_single_action()`); the trigger request is never blocked.

Filters: `agency_cdn_purge_urls`, `agency_cdn_purge_tags`,
`agency_cdn_http_timeout`.

## Cache-bypass cookie

When a request carries the configured cookie, the block sends:

```text
Cache-Control: no-store, no-cache, must-revalidate, max-age=0
Pragma: no-cache
X-Agency-Cache-Bypass: 1
Vary: Cookie
```

This tells the origin and cooperative proxies not to cache. **Cloudflare/Fastly
must also be configured at the edge** to bypass cache for that cookie; the block
cannot change edge rules. Anyone who can set the cookie can bypass cache, so use
it for preview/staff workflows, not as an authorization control. The name is
sanitised with `sanitize_key()`.

## Response headers

`headers` is merged into `wp_headers`. Names must match
`[A-Za-z0-9-]{1,64}`; values are stripped of CR/LF. The block ignores
`Content-Length`, `Transfer-Encoding`, `Connection` and `Set-Cookie`. Existing
headers with the same name are replaced case-insensitively. Use this for
`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` or custom
edge-routing hints, not for cookies.

## Security and operations

- Tokens are read with `agency_setting('cdn', 'api_token')`; never put them in
  this README, logs or a browser. The manifest masks the setting.
- Failures log only the provider and HTTP status/error code through
  `agency_log('cdn', …)`; no tokens, request bodies or response bodies.
- Purge requests use a 15-second timeout (filterable 5–60). For critical purges,
  monitor `agency_log` or the edge provider's audit log.
- Cloudflare tag purges and Fastly surrogate-key purges depend on matching tags
  being emitted by the edge configuration. The block's WordPress tags are a
  convention, not automatic edge keys.
- A full purge after updates is expensive on large sites; leave
  `purge_on_plugin_update` off unless content references versioned assets.
- Configure the CDN to respect origin `Cache-Control` and the bypass cookie.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `save_post` | 34 |
| `add_action` | `transition_comment_status` | 35 |
| `add_action` | `upgrader_process_complete` | 36 |
| `add_filter` | `wp_headers` | 39 |
| `add_action` | `send_headers` | 40 |
| `add_action` | `admin_notices` | 41 |

## Official sources

- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]

## Repository evidence

- [modules/cdn/module.json](<../../modules/cdn/module.json>)
- [modules/cdn/README.md](<../../modules/cdn/README.md>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
