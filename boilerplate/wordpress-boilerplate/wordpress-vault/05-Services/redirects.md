---
title: "Redirects and 404 Log service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Config-driven exact, slash and opt-in regex redirects, optional 404 forwarding, a capped 404 log and a Tools screen for promoting missed paths into redirects."
sources: ["rewrite"]
repo_paths: ["modules/redirects/module.json", "modules/redirects/README.md", "modules/redirects/redirects.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Redirects and 404 Log service

## Responsibility and activation

Config-driven exact, slash and opt-in regex redirects, optional 404 forwarding, a capped 404 log and a Tools screen for promoting missed paths into redirects.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show redirects` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `rules` | array | `[]` |  | Array of {from, to, status} objects. from is a site-relative path; prefix it with regex: to use a PCRE pattern. status is 301, 302, 307 or 308. |
| `log_404` | boolean | `true` |  | Record recent front-end 404 paths in a capped option for review under Tools. |
| `redirect_404_to` | string | `""` |  | Optional site-relative path or absolute URL that receives a 302 after a 404 is logged. Leave empty to keep the 404 response. |
| `preserve_query` | boolean | `true` |  | Append the original query string to redirect destinations that do not already include one. |
| `case_sensitive` | boolean | `false` |  | Match paths case-sensitively. Leave false to treat /About and /about as the same path. |
| `max_log_rows` | integer | `500` | minimum=10; maximum=5000 | Maximum number of recent 404 records kept in the option. Oldest rows are discarded first. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Coordinate config rules and promoted runtime rules with WordPress canonical redirects, headless routing, SEO, and edge-cached redirects. See [[03-Theme/Publishing Navigation and SEO]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Check source/query/trailing-slash rules, loops/chains, destination scheme, precedence, 404 log cap and Tools permissions. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Handles config-driven redirects, optional 404 forwarding, a capped 404 log and a
**Tools → Redirects** screen for turning missed paths into redirects without a
deploy.

## What it owns

- `template_redirect` priority 1 matching and redirects.
- `template_redirect` 404 logging and optional 302 fallback.
- Tools screen `tools.php?page=agency-redirects`.
- `admin_post_agency_redirects_promote` with capability and nonce checks.
- Options `agency_redirects_404_log` and `agency_redirects_rules`.

## Rule shape

```json
{
  "redirects": {
    "rules": [
      { "from": "/old-page", "to": "/new-page", "status": 301 },
      { "from": "/campaign", "to": "https://example.com/landing", "status": 302 },
      { "from": "regex:#^/journal/(\\d{4})/(.+)$#", "to": "/writing/$2", "status": 301 }
    ]
  }
}
```

- Literal rules match the exact path and its trailing-slash variant. With
  `case_sensitive: false` (the default), `/About` and `/about` are equivalent.
- A rule may use a trailing `/` or not; both forms match both request variants.
- Regex rules are only used when `from` starts with `regex:`. The remaining
  string is used as a full PCRE pattern **with delimiters and modifiers**, for
  example `regex:#^/old/(.*)$#i`. Invalid patterns are skipped and logged.
  `to` is passed to `preg_replace()`, so `$1` backreferences work.
- Status codes outside 301/302/307/308 fall back to 301.
- Self-redirects (the destination path equals the request path and has no query)
  are skipped to avoid loops.

## Tools screen

**Tools → Redirects** shows the active rule count, a promote form and the most
recent 404 rows (newest first). The promote form requires `manage_options` and a
`agency_redirects_promote` nonce. Promoted rules are stored in
`agency_redirects_rules` and merged with the config rules; the config remains the
canonical source. The stored list is capped at 500 rules.

404 rows contain time, path, query and referrer only. IP addresses and user
agents are not recorded. The log is capped by `max_log_rows`; the oldest rows
are discarded first.

## Operational notes

- Redirects are skipped in wp-admin, AJAX, cron, REST requests, WP-CLI and
  `wp-login.php`. They run before `redirect_canonical`, so explicit rules win.
- The request path is normalised for subdirectory installs, leading slashes and
  trailing-slash variants. `preserve_query` inserts the query before any
  destination fragment.
- External destinations are allowed; `javascript:` and other non-HTTP schemes
  are rewritten through `home_url()` and then `esc_url_raw()`.
- The 404 fallback uses status 302 after logging. If you want a permanent
  catch-all, add a normal rule instead.
- `redirect_404_to` and promoted rules are not shown in the Agency Blocks
  inspector; use this Tools screen or the option.
- Filter `agency_redirect_target` to adjust the final destination before headers
  are sent.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `template_redirect` | 41 |
| `add_action` | `admin_menu` | 42 |
| `add_action` | `admin_post_agency_redirects_promote` | 43 |

## Official sources

- [rewrite](https://developer.wordpress.org/reference/functions/flush_rewrite_rules/) · [[90-Sources/rewrite]]

## Repository evidence

- [modules/redirects/module.json](<../../modules/redirects/module.json>)
- [modules/redirects/README.md](<../../modules/redirects/README.md>)
- [modules/redirects/redirects.php](<../../modules/redirects/redirects.php>)
