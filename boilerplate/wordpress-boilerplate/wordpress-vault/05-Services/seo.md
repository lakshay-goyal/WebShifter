---
title: "SEO Essentials service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Search metadata, canonical URLs, robots directives, Open Graph, Twitter cards, JSON-LD and robots.txt additions with automatic deferral to an active SEO plugin."
sources: ["sitemaps"]
repo_paths: ["modules/seo/module.json", "modules/seo/README.md", "modules/seo/seo.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# SEO Essentials service

## Responsibility and activation

Search metadata, canonical URLs, robots directives, Open Graph, Twitter cards, JSON-LD and robots.txt additions with automatic deferral to an active SEO plugin.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show seo` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `defer_to_plugin` | boolean | `true` |  | When Yoast SEO, Rank Math, All in One SEO or SEOPress is active, output no SEO tags so the plugin remains the single source of truth. |
| `title_separator` | string | `"—"` |  | Separator used between the page title and site name in the document title. Leave empty to keep the current separator. |
| `default_description` | string | `""` |  | Fallback meta description for archives, the front page and any content without an excerpt. |
| `default_og_image` | string | `""` |  | Absolute URL of the image used when a page has no featured image. |
| `twitter_handle` | string | `""` |  | Site handle including or excluding the leading @ (for example @northwind). |
| `organization_name` | string | `""` |  | Name used in Organization and Article JSON-LD. Falls back to the site title when empty. |
| `organization_logo` | string | `""` |  | Absolute URL of the logo used in Organization JSON-LD. |
| `enable_jsonld` | boolean | `true` |  | Output Organization, WebSite, BreadcrumbList and Article structured data where appropriate. |
| `enable_sitemap` | boolean | `true` |  | Keep WordPress core's XML sitemap enabled. Set false to disable it without adding a replacement. |
| `noindex_search` | boolean | `true` |  | Add a noindex directive to internal search result pages. |
| `noindex_author` | boolean | `true` |  | Add a noindex directive to author archive pages. |
| `canonical` | boolean | `true` |  | Replace core's rel=canonical output with canonical URLs for singular content, archives and paginated pages. |
| `robots_txt_extra` | string | `""` |  | Extra lines appended to the virtual robots.txt. Plain text only; HTML is stripped. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Choose one metadata owner and coordinate sitemap, canonical/redirects, multilingual URLs, social media, and launch visibility. See [[03-Theme/Publishing Navigation and SEO]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Inspect rendered tags/robots/sitemap on home/singular/archive/pagination/search/404; verify deferral to installed SEO plugin. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Owns the small, portable part of technical SEO: document title separator, meta
description, canonical URLs, robots directives, Open Graph/Twitter cards,
JSON-LD and robots.txt additions. It is intentionally not a full SEO plugin.
There is no admin settings screen; everything is tuned in `agency.config.json`
under `settings.seo`.

## What it owns

- `document_title_separator` — sets the separator without rewriting the title.
- `wp_head` — description, canonical, Open Graph and Twitter tags.
- `wp_robots` — `noindex` for search results, author archives and 404s.
- `wp_head` JSON-LD — Organization and WebSite on every page, plus
  BreadcrumbList and Article on singular content.
- `robots_txt` — optional extra lines appended to the virtual file.
- `wp_sitemaps_enabled` — can disable WordPress core's sitemap. It never creates
  a second sitemap.

## Integration points

Filters:

- `agency_seo_defer_to_plugin` — force `false` to make this block own SEO even
  when a plugin is detected, or `true` to defer for another plugin family.
- `agency_seo_description` — change the final description string.
- `agency_seo_og_image` — change the social image URL.

Behaviour notes:

- Plugin detection checks `WPSEO_VERSION`, `RANK_MATH_VERSION`,
  `AIOSEO_VERSION`, `SEOPRESS_VERSION`, active plugin basenames and network
  active plugins. Detection is re-checked at output time, so constants loaded
  later in the request are still honoured.
- Canonical output is skipped for search and 404 pages. Core's `rel_canonical`
  is removed only when this block is not deferring.
- `robots_txt_extra` is ignored while deferring, because the plugin owns that
  file.
- Values are escaped at output (`esc_attr`, `esc_url`); JSON-LD is encoded with
  `wp_json_encode` and `</` is rewritten to avoid a script breakout.
- If you disable `defer_to_plugin` while an SEO plugin is also emitting tags,
  expect duplicate metadata. Pick one owner.
- WordPress core already ships the sitemap. `enable_sitemap` toggles core's
  sitemap only; SEO plugins generally disable core's sitemap themselves.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `wp` | 35 |
| `add_filter` | `document_title_separator` | 37 |
| `add_action` | `wp_head` | 38 |
| `add_filter` | `wp_robots` | 39 |
| `add_action` | `wp_head` | 40 |
| `add_filter` | `robots_txt` | 41 |
| `add_filter` | `wp_sitemaps_enabled` | 42 |

## Official sources

- [sitemaps](https://developer.wordpress.org/reference/classes/wp_sitemaps/) · [[90-Sources/sitemaps]]

## Repository evidence

- [modules/seo/module.json](<../../modules/seo/module.json>)
- [modules/seo/README.md](<../../modules/seo/README.md>)
- [modules/seo/seo.php](<../../modules/seo/seo.php>)
