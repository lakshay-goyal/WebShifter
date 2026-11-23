---
title: "Security Hardening service"
type: "reference"
updated: "2026-11-11"
status: "repository-observation"
summary: "Hardens WordPress defaults: XML-RPC, version disclosure, user enumeration, login brute force, security headers and optional HTTPS enforcement."
sources: ["hardening"]
repo_paths: ["modules/security/module.json", "modules/security/README.md", "modules/security/security.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Security Hardening service

## Responsibility and activation

Hardens WordPress defaults: XML-RPC, version disclosure, user enumeration, login brute force, security headers and optional HTTPS enforcement.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show security` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the security hardening block on or off without removing it from the composition. |
| `disable_xmlrpc` | boolean | `true` |  | Disable the XML-RPC endpoint and remove all XML-RPC methods, including pingbacks. |
| `remove_version` | boolean | `true` |  | Remove generator/core version disclosure while preserving theme/plugin asset cache keys. |
| `disable_file_editor` | boolean | `true` |  | Define DISALLOW_FILE_EDIT so administrators cannot edit theme and plugin PHP from wp-admin. |
| `disable_user_enumeration` | boolean | `true` |  | Block REST user listings for guests, remove the users sitemap and stop author-ID scanning. |
| `security_headers` | boolean | `true` |  | Send X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options and optional HSTS headers. |
| `force_https` | boolean | `false` |  | Redirect front-end and admin HTTP requests to HTTPS. Enable only when TLS termination is configured correctly. |
| `login_limit` | boolean | `true` |  | Throttle repeated failed logins by client IP and username using a short-lived transient. |
| `login_limit_attempts` | integer | `5` | minimum=1; maximum=100 | Failed attempts allowed per IP and username inside the window before authentication is refused. |
| `login_limit_window` | integer | `900` | minimum=60 | Seconds the failed-attempt counter survives. The lockout expires automatically; it never becomes permanent. |
| `disable_pingbacks` | boolean | `true` |  | Close pingbacks/trackbacks and remove the X-Pingback header and XML-RPC pingback methods. |
| `restrict_rest_users` | boolean | `false` |  | Remove /wp/v2/users endpoints for unauthenticated requests. Requires disable_user_enumeration for sitemap and author-scan blocking. |
| `block_author_scan` | boolean | `true` |  | Return a 404 for numeric ?author=N requests used to enumerate usernames. |
| `hsts_max_age` | integer | `31536000` | minimum=0 | Seconds browsers should remember HTTPS. Set to 0 to disable HSTS. Sent only over HTTPS or when force_https is enabled. |
| `headers` | object | `{}` |  | Additional response headers as name/value pairs. Names are validated and unsafe values are ignored. |

## Presets

- `balanced`: Balanced; overrides `{}`.
- `strict`: Strict; overrides `{"force_https": true, "login_limit_attempts": 3, "login_limit_window": 1800, "restrict_rest_users": true, "hsts_max_age": 63072000, "headers": {"Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Resource-Policy": "same-origin"}}`.

## Cross-service consequences

Coordinate HTTPS/proxy headers, capabilities, rate limits, embedding/CSP, user APIs, and performance asset versions. Header removal is not patch management. See [[08-Operations/Security and Input Boundaries]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test login failures/success/expiry, proxy IPs, HTTPS redirects, REST user policy, actual headers and embed compatibility. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns the baseline hardening layer for a WordPress site: XML-RPC and
pingback shutdown, version disclosure removal, file-editor lockdown, user
enumeration protection, failed-login throttling, optional HTTPS enforcement and
response security headers. It is a must-use block loaded by `agency-loader.php`
and requires `core` for `agency_config()` and the logging helpers.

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `xmlrpc_enabled` | 32 |
| `add_filter` | `xmlrpc_methods` | 33 |
| `add_filter` | `wp_headers` | 34 |
| `add_filter` | `the_generator` | 39 |
| `add_filter` | `script_loader_src` | 40 |
| `add_filter` | `style_loader_src` | 41 |
| `add_filter` | `pings_open` | 45 |
| `add_filter` | `xmlrpc_methods` | 46 |
| `add_filter` | `wp_headers` | 47 |
| `add_action` | `send_headers` | 50 |
| `add_action` | `template_redirect` | 53 |
| `add_action` | `admin_init` | 54 |
| `add_action` | `login_init` | 55 |
| `add_filter` | `authenticate` | 59 |
| `add_action` | `wp_login_failed` | 60 |
| `add_action` | `wp_login` | 61 |
| `add_action` | `template_redirect` | 64 |
| `add_filter` | `rest_endpoints` | 65 |
| `add_filter` | `wp_sitemaps_add_provider` | 66 |

## Official sources

- [hardening](https://developer.wordpress.org/advanced-administration/security/hardening/) · [[90-Sources/hardening]]

## Repository evidence

- [modules/security/module.json](<../../modules/security/module.json>)
- [modules/security/README.md](<../../modules/security/README.md>)
- [modules/security/security.php](<../../modules/security/security.php>)


Current commerce integration and verification: [[01-Repository/Storefront Parity]]. Read the owning module README and [ecommerce coverage](../../docs/architecture/ecommerce-features.md) for the native section, class, checkout and client-reuse contracts.
