# Multilingual Helpers block

A deliberately small locale layer: hreflang tags, a language switcher and an
optional browser-language redirect. It does **not** translate content, duplicate
posts, register language taxonomies or manage translation workflows. Use
Polylang, WPML or qTranslate for real content translation; this block detects
those plugins and steps aside.

Disabled by default.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Master switch |
| `default_locale` | string | `en_US` | x-default and fallback locale |
| `locales` | array | `[]` | `{locale, label, url?}` entries |
| `hreflang` | boolean | `true` | Print alternate + x-default links |
| `browser_redirect` | boolean | `false` | First-visit Accept-Language redirect |
| `cookie_name` | string | `agency_lang` | Locale preference cookie |
| `switcher_style` | enum `list`, `dropdown` | `list` | Default shortcode rendering |

Preset: `default`.

### Locale entry

```json
{
  "locale": "en_GB",
  "label": "English (UK)",
  "url": "https://example.co.uk/"
}
```

- `locale` is a WordPress locale (`en_GB`, `fr_FR`, `de_DE`) or a BCP-47-ish tag.
  Output uses a hyphen (`en-GB`) for hreflang and `lang` attributes.
- `label` is what visitors see. It falls back to the locale code.
- `url` must be the **equivalent page** in that locale. It is required for
  hreflang. The switcher still lists entries without a URL, linking to the
  current page with `?agency_lang=<locale>`.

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
