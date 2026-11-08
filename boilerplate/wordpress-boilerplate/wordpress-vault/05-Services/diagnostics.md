---
title: "Diagnostics service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Read-only Tools diagnostics, a capability-gated REST report, debug.log tailing and Site Health tests for HTTPS, debug mode, object cache and cron."
sources: ["site-health"]
repo_paths: ["modules/diagnostics/module.json", "modules/diagnostics/README.md", "modules/diagnostics/diagnostics.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Diagnostics service

## Responsibility and activation

Read-only Tools diagnostics, a capability-gated REST report, debug.log tailing and Site Health tests for HTTPS, debug mode, object cache and cron.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show diagnostics` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the diagnostics block on or off without removing it from the composition. |
| `admin_page` | boolean | `true` |  | Add a read-only Diagnostics screen under Tools. |
| `system_info` | boolean | `true` |  | Show PHP, WordPress, database, theme, disk, cron and block manifest details. |
| `log_tail` | boolean | `true` |  | Show the end of debug.log on the admin page after a capability and nonce check. |
| `log_lines` | integer | `100` | minimum=10; maximum=1000 | Number of debug.log lines to display, from 10 to 1000. |
| `slow_hooks` | boolean | `false` |  | Record approximate hook timings while the Diagnostics screen loads and show the slowest hooks. |
| `health_checks` | boolean | `true` |  | Add Site Health tests for HTTPS, debug mode, object cache and WP-Cron. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Restricted diagnostics complement public health. Coordinate WP_DEBUG/log location and sanitized operational evidence. See [[08-Operations/Observability and Diagnostics]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Check allowed/forbidden REST and admin access, missing/large logs, Site Health output, and secret redaction. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns read-only operational visibility: a Tools screen, a
capability-gated REST report, a nonce-gated `debug.log` tail and four Site Health
tests. It requires `core` for settings, the manifest helper and REST helpers.

## Integration points

- **Tools → Diagnostics** (`tools.php?page=agency-diagnostics`) requires
  `manage_options`.
- **REST** `GET /wp-json/agency/v1/diagnostics` requires `manage_options`. It
  returns the system information and health booleans. It does **not** return the
  debug-log contents.
- **Site Health** adds four direct tests:
  - `agency_https` — HTTPS is in use.
  - `agency_debug_mode` — `WP_DEBUG`/`WP_DEBUG_DISPLAY` are appropriate for the
    environment.
  - `agency_object_cache` — an external object cache is active.
  - `agency_cron` — WP-Cron is not disabled and the next event is not overdue.

## Operational notes

- System information includes PHP, WordPress and database versions, server
  software, environment type, active theme, memory limit, disk free/total,
  object-cache status, WP-Cron status and the generated block manifest.
- The debug log path is resolved from `WP_DEBUG_LOG`: `true` maps to
  `WP_CONTENT_DIR/debug.log`, a string is used as a path, and `false` disables the
  feature. The tail reads at most the final 256 KB and then the configured number
  of lines, so a huge log cannot exhaust memory.
- Revealing the log tail requires both `manage_options` and a valid nonce
  (`agency_diagnostics_log`). The link is only rendered inside wp-admin, and no
  diagnostics output is registered on the front end.
- Log lines are masked before display: common `password`, `secret`, `token`,
  `api_key`, `authorization` and `Bearer` patterns are replaced with
  `[redacted]`, and lines are capped at 1,000 characters.
- `slow_hooks` attaches an `all` listener only when the Diagnostics page itself
  is requested. It attributes the time between hook starts to the previous hook;
  nested callbacks can make this approximate, so treat it as a pointer rather
  than a profiler.
- Site Health descriptions are escaped. The REST payload contains no filesystem
  paths or log lines.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `admin_menu` | 37 |
| `add_action` | `rest_api_init` | 40 |
| `add_filter` | `site_status_tests` | 43 |
| `add_action` | `all` | 51 |

## Official sources

- [site-health](https://developer.wordpress.org/reference/hooks/site_status_tests/) · [[90-Sources/site-health]]

## Repository evidence

- [modules/diagnostics/module.json](<../../modules/diagnostics/module.json>)
- [modules/diagnostics/README.md](<../../modules/diagnostics/README.md>)
- [modules/diagnostics/diagnostics.php](<../../modules/diagnostics/diagnostics.php>)
