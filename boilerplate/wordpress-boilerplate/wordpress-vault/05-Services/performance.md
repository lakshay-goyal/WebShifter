---
title: "Front-End Performance service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Trims WordPress front-end overhead: emoji and embed scripts, asset version queries, dashicons, jQuery Migrate, heartbeat and optional WooCommerce block CSS."
sources: ["optimization"]
repo_paths: ["modules/performance/module.json", "modules/performance/README.md", "modules/performance/performance.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Front-End Performance service

## Responsibility and activation

Trims WordPress front-end overhead: emoji and embed scripts, asset version queries, dashicons, jQuery Migrate, heartbeat and optional WooCommerce block CSS.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show performance` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the performance block on or off without removing it from the composition. |
| `disable_emojis` | boolean | `true` |  | Remove the WordPress emoji detection script, styles and resource hint. |
| `disable_embeds` | boolean | `true` |  | Remove oEmbed discovery links, host JavaScript and the public oEmbed REST route. |
| `remove_query_strings` | boolean | `false` |  | Strip the ver query argument from front-end script and style URLs. Leave off if a CDN or proxy relies on it for cache busting. |
| `disable_dashicons_frontend` | boolean | `true` |  | Dequeue the dashicons stylesheet on the front end for logged-out visitors. Logged-in users keep it for the admin bar. |
| `disable_jquery_migrate` | boolean | `true` |  | Remove jQuery Migrate from the front-end jQuery dependency chain. Admin and the editor are untouched. |
| `disable_heartbeat` | boolean | `false` |  | Remove the Heartbeat API on the front end. Admin and the editor keep heartbeat so autosave and post locking continue to work. |
| `heartbeat_interval` | integer | `60` | minimum=15 | Heartbeat interval in seconds for admin screens and the editor. Values below 15 are raised to 15. |
| `add_preconnect` | array | `[]` |  | Absolute URLs added as preconnect and dns-prefetch resource hints, for example https://fonts.gstatic.com. |
| `cache_headers` | boolean | `true` |  | Send cache-control headers for anonymous GET HTML and no-store headers for logged-in, cart and checkout responses. |
| `disable_woocommerce_blocks_css` | boolean | `false` |  | Dequeue WooCommerce Blocks styles outside cart and checkout. Only enable when the theme supplies equivalent styling. |

## Presets

- `safe`: Safe; overrides `{}`.
- `aggressive`: Aggressive; overrides `{"remove_query_strings": true, "disable_heartbeat": true, "heartbeat_interval": 120, "disable_dashicons_frontend": true, "disable_jquery_migrate": true, "disable_woocommerce_blocks_css": true}`.

## Cross-service consequences

Asset trimming is distinct from page/object caching. Coordinate security version stripping, Woo assets/fragments, Heartbeat and editor behavior. See [[08-Operations/Performance Plan]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Measure before/after cold/warm paths; test editor, legacy JS, checkout, mini-cart, consent, dependencies and actual cache headers. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns low-risk front-end asset cleanup and HTTP caching hints. It
removes WordPress emoji/embed overhead, optionally strips asset version query
arguments, manages dashicons, jQuery Migrate and Heartbeat, adds resource hints
and sends cache-control headers for anonymous HTML. It requires `core` for
settings and logging.

## Operational notes

- Admin, editor, AJAX and REST requests are explicitly skipped by the asset
  filters. The jQuery Migrate removal only touches the front-end dependency
  chain; wp-admin and the block editor keep Migrate.
- `disable_embeds` removes oEmbed discovery links and the host script on the
  front end, and removes the public oEmbed REST route for logged-out requests
  only. Logged-in editors keep the route so embed previews in the block editor
  continue to work.
- `disable_heartbeat` removes Heartbeat on the front end only. In wp-admin the
  interval is throttled through `heartbeat_settings` so autosave, post locking
  and the editor continue to work.
- `disable_dashicons_frontend` only dequeues dashicons for logged-out visitors.
  Logged-in users keep the stylesheet for the admin bar. If a theme uses
  dashicons for front-end icons, turn this off or move those icons to SVG.
- `remove_query_strings` is off by default because some CDNs and page caches use
  `?ver=` for invalidation. Enable it only after confirming the cache strategy.
- `add_preconnect` accepts absolute URLs. Each entry is sanitised with
  `esc_url_raw()` and added to both the `preconnect` and `dns-prefetch` resource
  hint lists. Relative URLs are ignored.
- Anonymous GET HTML receives `Cache-Control: public, max-age=600,
  s-maxage=600, stale-while-revalidate=60`. Logged-in requests, WooCommerce
  cart/checkout/account pages, previews, 404s, search, feeds and trackbacks
  receive `no-store`. If a full-page cache plugin is active, make sure its
  cookie rules are at least as strict as these headers.
- `disable_woocommerce_blocks_css` never runs on cart, checkout or account
  pages. It is opt-in because removing block styles without theme replacements
  can break WooCommerce layouts.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `script_loader_src` | 34 |
| `add_filter` | `style_loader_src` | 35 |
| `add_action` | `wp_enqueue_scripts` | 39 |
| `add_action` | `wp_default_scripts` | 43 |
| `add_action` | `wp_enqueue_scripts` | 47 |
| `add_filter` | `heartbeat_settings` | 50 |
| `add_filter` | `wp_resource_hints` | 51 |
| `add_action` | `send_headers` | 54 |
| `add_action` | `wp_enqueue_scripts` | 58 |
| `add_filter` | `wp_resource_hints` | 71 |
| `add_filter` | `embed_oembed_discover` | 79 |
| `add_filter` | `rest_endpoints` | 80 |

## Official sources

- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]

## Repository evidence

- [modules/performance/module.json](<../../modules/performance/module.json>)
- [modules/performance/README.md](<../../modules/performance/README.md>)
- [modules/performance/performance.php](<../../modules/performance/performance.php>)
