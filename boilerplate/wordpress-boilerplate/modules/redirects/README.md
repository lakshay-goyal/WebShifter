# Redirects and 404 Log block

Handles config-driven redirects, optional 404 forwarding, a capped 404 log and a
**Tools → Redirects** screen for turning missed paths into redirects without a
deploy.

## What it owns

- `template_redirect` priority 1 matching and redirects.
- `template_redirect` 404 logging and optional 302 fallback.
- Tools screen `tools.php?page=agency-redirects`.
- `admin_post_agency_redirects_promote` with capability and nonce checks.
- Options `agency_redirects_404_log` and `agency_redirects_rules`.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `rules` | array | `[]` | Objects `{from, to, status}`. `from` is site-relative; prefix `regex:` for a PCRE pattern. `status` is 301/302/307/308. |
| `log_404` | boolean | `true` | Store recent front-end 404 paths. |
| `redirect_404_to` | string | `""` | Optional path/URL receiving a 302 after a 404 is logged. Empty keeps the 404. |
| `preserve_query` | boolean | `true` | Carry the original query string when the destination has none. |
| `case_sensitive` | boolean | `false` | Match literal paths case-sensitively. |
| `max_log_rows` | integer | `500` | Cap on the 404 option (10–5000). |

## Preset

| Preset | Behaviour |
| --- | --- |
| `default` | Logging on, query preservation on, case-insensitive literal matching. |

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
