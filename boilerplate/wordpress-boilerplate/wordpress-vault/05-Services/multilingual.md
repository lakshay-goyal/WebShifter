---
title: "Multilingual Helpers service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Lightweight locale routing, hreflang output, a language switcher shortcode and optional first-visit browser-language redirect. Not a translation engine."
sources: ["i18n"]
repo_paths: ["modules/multilingual/module.json", "modules/multilingual/README.md", "modules/multilingual/multilingual.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Multilingual Helpers service

## Responsibility and activation

Lightweight locale routing, hreflang output, a language switcher shortcode and optional first-visit browser-language redirect. Not a translation engine.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `false`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show multilingual` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `false` |  | Enable hreflang, the language switcher and optional locale redirects. |
| `default_locale` | string | `"en_US"` |  | WordPress-style locale used for x-default and as the fallback when no cookie or query value is present. |
| `locales` | array | `[]` |  | Array of {locale,label,url?} objects. The URL must point at the equivalent page in that locale; it is required for hreflang output. |
| `hreflang` | boolean | `true` |  | Print alternate hreflang links and an x-default link in wp_head. |
| `browser_redirect` | boolean | `false` |  | On the first visit to the front page, redirect to a configured locale matching Accept-Language and remember it in a cookie. Never redirects when the cookie is present. |
| `cookie_name` | string | `"agency_lang"` |  | Cookie that remembers the visitor's selected locale. Must be a valid cookie name. |
| `switcher_style` | string | `"list"` | enum=["list", "dropdown"] | Default rendering for [agency_language_switcher]. Can be overridden per shortcode with style="list\|dropdown". |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Helpers do not translate content. Coordinate translation plugin deferral, URLs, locale cache keys, language choice, and SEO. See [[06-Integrations/Localization and Multilingual Content]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test locale routes, no loops, missing translations, switcher targets, reciprocal hreflang and per-language caches. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

A deliberately small locale layer: hreflang tags, a language switcher and an
optional browser-language redirect. It does **not** translate content, duplicate
posts, register language taxonomies or manage translation workflows. Use
Polylang, WPML or qTranslate for real content translation; this block detects
those plugins and steps aside.

Disabled by default.

## Hreflang

`hreflang` outputs one `<link rel="alternate" hreflang="…" href="…">` per locale
that has a URL, plus `x-default` pointing at the default locale (or the home URL
when the default locale has no entry). Output runs on `wp_head` at priority 5.

Because the block has no page-to-page translation map, a static `url` is the
same on every page. That is fine for single-page/landing sites and separate
domains. For a multi-page site, use the
`agency_multilingual_locale_url` filter to compute the equivalent URL for the
current request:

```php
add_filter('agency_multilingual_locale_url', function (string $url, array $entry): string {
    if ($url === '' || !is_singular()) {
        return $url;
    }
    return trailingslashit($entry['url']) . ltrim((string) get_post_field('post_name', get_queried_object_id()), '/') . '/';
}, 10, 2);
```

That example assumes identical slugs; real translated slugs need a translation
plugin or your own map.

## Language switcher

```text
[agency_language_switcher]
[agency_language_switcher style="dropdown"]
[agency_language_switcher class="header-language"]
```

- `style` accepts `list` or `dropdown`. Invalid values fall back to the setting.
- List markup is a `<ul>` with links and `is-current` / `aria-current` on the
  active locale.
- Dropdown markup is a plain GET `<form>` with a `<select>` and submit button —
  no JavaScript, so it works with strict CSP.
- Each link carries `?agency_lang=<locale>`. On `init` the block validates the
  value, sets the preference cookie, and on `template_redirect` sends the visitor
  to the locale URL with the query parameter removed. Invalid values are ignored.
- Classes: `.agency-language-switcher`,
  `.agency-language-switcher--list|--dropdown`, `.agency-language-switcher__item`,
  `.is-current`, `.agency-language-switcher__form`. Style them in the theme.

## Cookie and browser redirect

- The cookie name is sanitised with `sanitize_key()`; empty falls back to
  `agency_lang`.
- Cookies are `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, path `COOKIEPATH`
  and domain `COOKIE_DOMAIN`, valid for 30 days.
- `browser_redirect` only runs on the front page/home, only for GET front-end
  requests, and only when the cookie is absent. It parses `Accept-Language`
  quality values, matches configured locales (exact tag first, then primary
  language only when the browser tag has no region), ignores the default locale,
  sets the cookie and redirects.
- There is no redirect on admin, AJAX, REST, feeds, robots or 404 requests.
- The redirect uses `wp_redirect()` because locale URLs may be on another domain.
  Only trusted configuration values are used; validate locale URLs before
  deploying.

## Deferring to a full plugin

If Polylang (`pll_current_language`), WPML (`ICL_SITEPRESS_VERSION` /
`SitePress`) or qTranslate (`QTRANS_VERSION` / `qtranxf_getLanguage`) is active,
the block registers nothing except an admin notice. Two systems emitting
hreflang or redirecting at once causes duplicate tags and redirect loops.

## Hooks

| Hook | Type | Notes |
| --- | --- | --- |
| `agency_multilingual_locales` | filter | Replace/normalise the locale list |
| `agency_multilingual_locale_url` | filter | Per-request alternate URL |

## Operational notes

- No machine translation and no content duplication are performed.
- No database tables or options are created; only the preference cookie.
- hreflang requires absolute URLs. Relative values are discarded.
- Test with `curl -H 'Accept-Language: fr-FR,fr;q=0.9'` before enabling
  `browser_redirect` in production.
- If the site uses a full translation plugin later, disable this block rather
  than running both.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `admin_notices` | 38 |
| `add_action` | `init` | 42 |
| `add_action` | `init` | 43 |
| `add_action` | `wp_head` | 44 |
| `add_action` | `template_redirect` | 45 |

## Official sources

- [i18n](https://developer.wordpress.org/plugins/internationalization/how-to-internationalize-your-plugin/) · [[90-Sources/i18n]]

## Repository evidence

- [modules/multilingual/module.json](<../../modules/multilingual/module.json>)
- [modules/multilingual/README.md](<../../modules/multilingual/README.md>)
- [modules/multilingual/multilingual.php](<../../modules/multilingual/multilingual.php>)
