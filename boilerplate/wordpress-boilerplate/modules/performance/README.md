# Front-End Performance block

This block owns low-risk front-end asset cleanup and HTTP caching hints. It
removes WordPress emoji/embed overhead, optionally strips asset version query
arguments, manages dashicons, jQuery Migrate and Heartbeat, adds resource hints
and sends cache-control headers for anonymous HTML. It requires `core` for
settings and logging.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `disable_emojis` | boolean | `true` | Remove emoji scripts, styles, filters and resource hint |
| `disable_embeds` | boolean | `true` | Remove oEmbed discovery links, host JS and public oEmbed route |
| `remove_query_strings` | boolean | `false` | Strip `ver` from front-end script/style URLs |
| `disable_dashicons_frontend` | boolean | `true` | Dequeue dashicons for logged-out visitors |
| `disable_jquery_migrate` | boolean | `true` | Remove jQuery Migrate from the front-end dependency chain |
| `disable_heartbeat` | boolean | `false` | Remove Heartbeat on the front end only |
| `heartbeat_interval` | integer | `60` | Heartbeat interval in seconds (minimum 15) |
| `add_preconnect` | array | `[]` | URLs added as `preconnect` and `dns-prefetch` hints |
| `cache_headers` | boolean | `true` | Set cache/no-store headers for HTML responses |
| `disable_woocommerce_blocks_css` | boolean | `false` | Dequeue `wc-block*` styles outside cart/checkout |

## Presets

- **safe** — defaults. Query strings stay intact and Heartbeat remains available
  on the front end.
- **aggressive** — strips asset version queries, disables front-end Heartbeat,
  throttles it to 120 seconds, and removes WooCommerce block CSS outside cart,
  checkout and account pages.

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
