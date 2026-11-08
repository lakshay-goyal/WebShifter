---
title: "Maintenance Mode service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Serves a branded maintenance response with administrator, IP allowlist, bypass-cookie and feed exemptions plus optional automatic expiry."
sources: ["hardening"]
repo_paths: ["modules/maintenance/module.json", "modules/maintenance/README.md", "modules/maintenance/maintenance.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Maintenance Mode service

## Responsibility and activation

Serves a branded maintenance response with administrator, IP allowlist, bypass-cookie and feed exemptions plus optional automatic expiry.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `false`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show maintenance` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `false` |  | Serve the maintenance response to visitors. Disabled by default. |
| `title` | string | `"Temporarily offline"` |  | Heading shown on the maintenance page. |
| `message` | string | `"We are performing scheduled maintenance. Please check back soon."` |  | Body copy shown on the maintenance page. Basic HTML is allowed. |
| `allow_admins` | boolean | `true` |  | Let users with manage_options bypass maintenance mode. |
| `allowed_ips` | array | `[]` |  | Client IP addresses that always bypass maintenance mode, for example QA or monitoring hosts. |
| `bypass_key` | string | `""` | sensitive=false | Query key that grants a temporary bypass, for example ?preview=1. Treat it as a shared secret; rotating it invalidates existing cookies. |
| `status_code` | integer | `503` | enum=[503, 307] | Response status for the maintenance page. 503 is recommended; 307 is available for proxy-driven temporary redirects. |
| `end_time` | string | `""` |  | Optional ISO 8601 or strtotime-compatible date/time. Maintenance stops automatically at this instant. |
| `allow_feeds` | boolean | `false` |  | Let feed requests through while the rest of the site is in maintenance mode. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Coordinate response status/expiry/bypass with monitoring, edge caches, administrators, feeds and external probes. A bypass cookie is not identity. See [[08-Operations/Deployment and Versions]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test anonymous/admin/IP/cookie access, expiry, status/Retry-After, REST/cron exemptions, and cached maintenance responses. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns the public maintenance response. It serves a small branded HTML
page with the correct status and `Retry-After`, while keeping operational
surfaces available. It requires `core` for settings, logging and client IP
helpers.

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `template_redirect` | 27 |

## Official sources

- [hardening](https://developer.wordpress.org/advanced-administration/security/hardening/) · [[90-Sources/hardening]]

## Repository evidence

- [modules/maintenance/module.json](<../../modules/maintenance/module.json>)
- [modules/maintenance/README.md](<../../modules/maintenance/README.md>)
- [modules/maintenance/maintenance.php](<../../modules/maintenance/maintenance.php>)
