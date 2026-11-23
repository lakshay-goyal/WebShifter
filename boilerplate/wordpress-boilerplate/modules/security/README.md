# Security Hardening block

This block owns the baseline hardening layer for a WordPress site: XML-RPC and
pingback shutdown, version disclosure removal, file-editor lockdown, user
enumeration protection, failed-login throttling, optional HTTPS enforcement and
response security headers. It is a must-use block loaded by `agency-loader.php`
and requires `core` for `agency_config()` and the logging helpers.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch for the block |
| `disable_xmlrpc` | boolean | `true` | Disable the XML-RPC endpoint and remove every XML-RPC method |
| `remove_version` | boolean | `true` | Remove generator/core version disclosure; preserve theme/plugin asset versions for cache invalidation |
| `disable_file_editor` | boolean | `true` | Define `DISALLOW_FILE_EDIT` before wp-admin loads |
| `disable_user_enumeration` | boolean | `true` | Remove guest REST user routes, users sitemap and numeric author scans |
| `security_headers` | boolean | `true` | Send the baseline security headers |
| `force_https` | boolean | `false` | Redirect HTTP front-end, admin and login requests to HTTPS |
| `login_limit` | boolean | `true` | Enable failed-login throttling |
| `login_limit_attempts` | integer | `5` | Failed attempts allowed in the window |
| `login_limit_window` | integer | `900` | Window/lockout duration in seconds |
| `disable_pingbacks` | boolean | `true` | Close pingbacks and remove XML-RPC pingback methods |
| `restrict_rest_users` | boolean | `false` | Also remove guest `/wp/v2/users` routes |
| `block_author_scan` | boolean | `true` | Return 404 for numeric `?author=N` requests |
| `hsts_max_age` | integer | `31536000` | HSTS max-age; `0` disables HSTS |
| `headers` | object | `{}` | Extra response headers as `name => value` pairs |

## Presets

- **balanced** — safe defaults for a marketing/content site. HTTPS is not forced.
- **strict** — 3 attempts / 30 minute window, guest REST user routes removed,
  HSTS for two years, `Cross-Origin-Opener-Policy` and
  `Cross-Origin-Resource-Policy` added, and HTTPS enforcement enabled. Confirm
  TLS termination before selecting this preset; a misconfigured proxy can cause
  redirect loops.

## Operational notes

- `DISALLOW_FILE_EDIT` is defined lazily. Because this is a must-use block, the
  constant is set before wp-admin loads but not before `wp-config.php`. If the
  constant must be authoritative, also set it in `wp-config.php`.
- Failed logins are counted per client IP **and** username. The counter is a
  transient with an absolute expiry, so a lockout expires after
  `login_limit_window` even if an attacker keeps trying. A successful login
  clears the counter.
- The login limiter uses `agency_client_ip()`, which reads `REMOTE_ADDR`. If the
  site is behind a proxy, configure WordPress/proxy headers so the real client
  address is visible; otherwise all traffic shares one bucket.
- `force_https` skips WP-CLI, cron, AJAX, XML-RPC and REST requests. REST clients
  should already call the HTTPS origin directly.
- `?author=N` blocking only applies to front-end requests, never admin, REST,
  cron, AJAX or WP-CLI. Non-numeric author slugs are left alone.
- Security headers are sent on web requests through `send_headers`. HSTS is only
  emitted when the current request is HTTPS or `force_https` is on. Extra header
  names are validated and CR/LF characters are stripped from values.
- `X-Frame-Options: SAMEORIGIN` is intentionally conservative. If a trusted
  third party embeds the site, move to a CSP `frame-ancestors` policy instead of
  relaxing this header.
- The block never logs usernames or passwords. It emits one `agency_log()`
  entry when it refuses an authentication attempt.
