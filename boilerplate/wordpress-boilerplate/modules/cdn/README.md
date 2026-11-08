# CDN & Cache Purging block

Queues edge-cache purges for Cloudflare, Fastly or a custom endpoint, adds
response headers and provides a preview cache-bypass cookie. Purge work runs in
WP-Cron/Action Scheduler so saving a post never waits on a remote API.

Disabled by default.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Master switch |
| `provider` | enum `none`, `cloudflare`, `fastly`, `custom` | `none` | Purge backend |
| `zone_id` | string | `""` | Cloudflare zone ID or Fastly service ID |
| `api_token` | string (sensitive, env `AGENCY_CDN_API_TOKEN`) | `""` | Cloudflare token or Fastly key |
| `purge_on_post_save` | boolean | `true` | Purge published post saves |
| `purge_on_comment` | boolean | `false` | Purge on comment approval |
| `purge_on_plugin_update` | boolean | `false` | Full purge after plugin/theme/core updates |
| `custom_purge_url` | string | `""` | JSON POST endpoint for the custom provider |
| `cache_bypass_cookie` | string | `agency_bypass` | Cookie that marks a request uncacheable |
| `headers` | object | `{}` | Extra origin response headers |

Presets: `default`, `cloudflare` (purges on content/comments/updates).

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
