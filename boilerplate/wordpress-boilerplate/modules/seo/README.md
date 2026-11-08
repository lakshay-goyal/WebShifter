# SEO Essentials block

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

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch for the block. |
| `defer_to_plugin` | boolean | `true` | Stop all output when Yoast SEO, Rank Math, All in One SEO, SEOPress or The SEO Framework is active. |
| `title_separator` | string | `—` | Separator between page title and site name. Empty keeps the existing separator. |
| `default_description` | string | `""` | Fallback description when the queried content has no excerpt, term description or author bio. |
| `default_og_image` | string | `""` | Absolute social image URL used when a singular entry has no featured image. |
| `twitter_handle` | string | `""` | X/Twitter site handle; a leading `@` is optional and normalised. |
| `organization_name` | string | `""` | Organization name in JSON-LD. Falls back to the site title. |
| `organization_logo` | string | `""` | Absolute logo URL for Organization JSON-LD. |
| `enable_jsonld` | boolean | `true` | Emit Organization/WebSite/BreadcrumbList/Article structured data. |
| `enable_sitemap` | boolean | `true` | Keep core's XML sitemap. `false` disables it; no replacement is added. |
| `noindex_search` | boolean | `true` | Add `noindex` to internal search result pages. |
| `noindex_author` | boolean | `true` | Add `noindex` to author archives. |
| `canonical` | boolean | `true` | Remove core's canonical tag and emit one canonical for singular, archive, front-page, posts-page and paginated views. |
| `robots_txt_extra` | string | `""` | Plain-text lines appended to `robots.txt`. HTML is stripped. |

## Preset

| Preset | Behaviour |
| --- | --- |
| `default` | All defaults; automatically defers to a major SEO plugin. |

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
