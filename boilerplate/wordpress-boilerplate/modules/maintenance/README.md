# Maintenance Mode block

This block owns the public maintenance response. It serves a small branded HTML
page with the correct status and `Retry-After`, while keeping operational
surfaces available. It requires `core` for settings, logging and client IP
helpers.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Serve maintenance mode |
| `title` | string | `Temporarily offline` | Page heading |
| `message` | string | maintenance copy | Body copy; basic HTML is allowed |
| `allow_admins` | boolean | `true` | Let `manage_options` users bypass |
| `allowed_ips` | array | `[]` | Exact client IPs that bypass |
| `bypass_key` | string | `""` | Query key that grants a temporary bypass cookie |
| `status_code` | integer | `503` | `503` or `307` |
| `end_time` | string | `""` | Optional automatic end date/time |
| `allow_feeds` | boolean | `false` | Let feed requests through |

## Presets

- **default** — maintenance off, administrators and the health endpoint exempt.

## Operational notes

- The response is rendered on `template_redirect`, after WordPress has parsed the
  request. wp-admin, WP-CLI, cron, AJAX, XML-RPC, REST and the
  `/wp-json/agency/v1/health` endpoint always bypass maintenance mode.
- Logged-in users with `manage_options` bypass when `allow_admins` is on. They can
  still reach `wp-login.php` because the login screen does not run
  `template_redirect`.
- `allowed_ips` uses exact matches against `agency_client_ip()` (`REMOTE_ADDR`).
  CIDR ranges are not supported. Behind a proxy, make sure the real client IP is
  available to WordPress.
- `bypass_key` is the query key that grants a temporary bypass. With
  `bypass_key: "preview"`, a request to `/?preview=1` sets an HttpOnly,
  SameSite=Lax cookie for 12 hours and redirects to the same URL without the
  query argument. For compatibility, `?agency_bypass=preview` is also accepted.
  The cookie stores a salted hash, not the key itself. Treat the key as a shared
  secret; rotating it invalidates old cookies.
- `end_time` accepts anything `strtotime()` understands. Prefer an ISO 8601 value
  with an explicit offset. Once the timestamp passes, maintenance stops
  automatically; the block does not schedule a cron event.
- `status_code` is limited to `503` (recommended, search-engine friendly) and
  `307`. A `307` is emitted with the maintenance body and `Retry-After`; this
  block deliberately does not add a `Location` header because no redirect target
  is configured. Use `307` only when an upstream proxy owns the redirect.
- `Retry-After` is derived from `end_time` when it is in the future (capped at one
  day); otherwise it defaults to one hour.
- The page sends `noindex, nofollow` and no-cache headers. It does not expose the
  bypass key, the end time, or any diagnostic data.
