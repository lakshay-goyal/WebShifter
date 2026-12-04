# Module catalogue

Generated from `modules/*/module.json`. Regenerate with:

```bash
bun run agency catalog --out docs/reference/module-catalog.md
```

## `accessibility` — Accessibility Baseline

Adds a skip link, visible focus styles, reduced-motion and touch-target CSS, language attributes and optional external-link indicators.

| | |
| --- | --- |
| Category | design |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the accessibility baseline on or off without removing it from the composition. |
| `skip_link` | boolean | `true` | Render a skip-to-content link at wp_body_open and style it to become visible on focus. |
| `focus_styles` | boolean | `true` | Add a consistent :focus-visible outline for keyboard users. |
| `reduced_motion` | boolean | `true` | Respect prefers-reduced-motion by shortening animations and transitions. |
| `min_touch_target` | boolean | `true` | Apply a 44px minimum touch target to links and buttons on coarse-pointer devices. |
| `fix_language_attributes` | boolean | `true` | Ensure the html element receives a lang attribute when the theme omits one. |
| `external_link_indicator` | boolean | `false` | Mark cross-origin links with a class and a screen-reader-only label using a small inline script. |

### Presets

- **default** — Default — inherits all defaults.

## `admin-ux` — Admin UX

Client-branded wp-admin polish: dashboard cleanup, login styling, footer text, menu order, update-nag suppression and admin color scheme.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `white-label` (White label) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Apply the admin customisations below. |
| `hide_admin_bar_frontend` | boolean | `false` | Remove the WordPress admin bar for all front-end requests. Explicitly a front-end change, never applied inside wp-admin. |
| `dashboard_widgets` | array | `["activity","right_now","quick_press"]` | Widget slugs to remove: activity, right_now, quick_press, news, primary, secondary, incoming_links, plugins, site_health, recent_comments, recent_drafts, browser_nag, php_nag. |
| `login_logo_url` | string | `""` | Absolute image URL applied to the login screen with CSS. Leave empty to keep the WordPress logo. |
| `login_message` | string | `""` | Message shown above the login form. Limited HTML is allowed through wp_kses_post. |
| `footer_text` | string | `""` | Replaces the default admin footer text. Limited HTML is allowed through wp_kses_post. |
| `custom_menu_order` | array | `[]` | Ordered list of admin menu slugs, for example dashboard, edit.php, edit.php?post_type=page, woocommerce. Empty keeps WordPress order. |
| `hide_update_nags` | boolean | `false` | Remove core maintenance/update notices for users without manage_options. Update checks and admin update screens are unchanged. |
| `remove_howdy` | boolean | `false` | Replace the account greeting in the admin toolbar with a neutral greeting. |
| `admin_color` | string | `"fresh"` | Force a registered scheme: fresh, light, modern, blue, coffee, ectoplasm, midnight, ocean or sunrise. Empty keeps the user's choice. |

### Presets

- **default** — Default — inherits all defaults.
- **white-label** — White label: Quieter dashboard and toolbar for client sites. Overrides: `dashboard_widgets=["activity","right_now","quick_press","primary","secondary"]`, `hide_update_nags=true`, `remove_howdy=true`

## `agency-agents` — Agency Agents

Client setup wizard, encrypted per-site credentials, starter-package import and raw JSON editing, agent telemetry with nightly rollups and attribution, and the Agents dashboard for the email, WhatsApp and Pinterest agents. Also builds the installable Agency Agents plugin.

| | |
| --- | --- |
| Category | marketing |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `telemetry_retention_days` | integer | `400` | Raw agent_event rows older than this are deleted by the nightly rollup; daily metrics are kept. Range: 30..3650. |

## `ai-abilities` — AI Abilities

Typed, permissioned site/content/search abilities for the WordPress Abilities API, with a guarded REST fallback for older WordPress versions.

| | |
| --- | --- |
| Category | ai |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `readonly` (Read only), `assistant` (Assistant), `admin` (Admin) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Register the Abilities API surface and the agency/v1/ai/* REST fallback. |
| `expose_site_info` | boolean | `true` | Register agency/site-info with site name, URL, locale, theme and published content counts. |
| `expose_content_summary` | boolean | `true` | Register agency/content-summary for title, excerpt, word count and status of a single post. |
| `expose_search` | boolean | `true` | Register agency/search-content for published-post search results. |
| `expose_post_reader` | boolean | `true` | Register agency/read-post with sanitized content and an explicit post-meta allowlist. |
| `expose_commerce` | boolean | `true` | Register read-only agency/search-products and agency/get-product when WooCommerce is active. No cart, checkout or payment tools. |
| `required_capability` | string | `"edit_posts"` | Capability every ability and fallback REST route requires. Use manage_options for a tighter surface. |
| `rate_limit` | integer | `30` | Maximum ability executions per rate window and client IP. Range: 1..300. |
| `rate_window` | integer | `60` | Fixed window length for the rate limiter. Range: 10..—. |
| `max_results` | integer | `10` | Hard cap on results returned by agency/search-content. Range: 1..50. |
| `allow_write` | boolean | `false` | Register one guarded agency/create-draft ability that can only create drafts, never publish. |

### Presets

- **readonly** — Read only: All read abilities, no draft creation. Overrides: `enabled=true`, `expose_site_info=true`, `expose_content_summary=true`, `expose_search=true`, `expose_post_reader=true`, `expose_commerce=true`, `allow_write=false`
- **assistant** — Assistant: Read abilities plus guarded draft creation for editorial assistants. Overrides: `allow_write=true`, `rate_limit=60`, `max_results=20`
- **admin** — Admin: All abilities, restricted to manage_options, with a higher rate limit. Overrides: `allow_write=true`, `required_capability="manage_options"`, `rate_limit=120`, `max_results=50`

## `analytics` — Analytics

Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper and GA4 WooCommerce ecommerce events.

| | |
| --- | --- |
| Category | marketing |
| Type | mu-plugin |
| Version | 1.1.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `ga4` (Google Analytics 4), `plausible` (Plausible), `gtm` (Google Tag Manager), `none` (None) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `provider` | string | `"none"` | Provider to inject. Use none when another plugin owns analytics or the site has no analytics. One of: `none`, `ga4`, `gtm`, `plausible`, `custom`. |
| `measurement_id` | string | `""` | Google Analytics 4 measurement ID such as G-ABC123DEF4. Used only by the ga4 provider. |
| `container_id` | string | `""` | Google Tag Manager container ID such as GTM-ABC1234. Used only by the gtm provider. |
| `domain` | string | `""` | Hostname reported to Plausible, for example northwind.example. Used only by the plausible provider. |
| `script_url` | string | `""` | Optional external script loaded by the custom provider. Leave empty to use only custom head/body snippets. |
| `anonymize_ip` | boolean | `true` | Add anonymize_ip to the GA4 configuration. GA4 anonymizes by default; exposed for reporting parity with older tags. |
| `respect_consent` | boolean | `true` | Gate provider scripts and the tracking helper on the consent block's analytics category when that block is enabled. |
| `track_logged_in` | boolean | `false` | Inject analytics for signed-in users. Leave false to keep staff activity out of client reports. |
| `ecommerce_events` | boolean | `true` | Send GA4 view_item, view_item_list, add_to_cart, view_cart and begin_checkout events on WooCommerce pages. Does nothing without WooCommerce. |
| `custom_head` | string | `""` | Trusted operator markup printed in wp_head for the custom provider. Not HTML-escaped; never store secrets here. |
| `custom_body` | string | `""` | Trusted operator markup printed in wp_footer for the custom provider. Not HTML-escaped; never store secrets here. |

### Presets

- **ga4** — Google Analytics 4: Inject a GA4 gtag.js tag. Set measurement_id in the client config. Overrides: `provider="ga4"`, `respect_consent=true`
- **plausible** — Plausible: Load the Plausible script for the configured domain. Overrides: `provider="plausible"`, `respect_consent=true`
- **gtm** — Google Tag Manager: Inject the GTM container and its noscript fallback. Set container_id. Overrides: `provider="gtm"`, `respect_consent=true`
- **none** — None: Disable injection while keeping the block in the composition. Overrides: `provider="none"`

## `backups` — Backups Policy

Configuration-only backup policy consumed by infrastructure/scripts/backup.sh, the deployment runbook and external schedulers. Contains no PHP.

| | |
| --- | --- |
| Category | operations |
| Type | config |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Whether the deployment should schedule and monitor backups. This is a declaration for infrastructure, not a PHP switch. |
| `schedule` | string | `"daily"` | Cadence the runbook maps to cron, systemd or a platform scheduler. One of: `hourly`, `twicedaily`, `daily`, `weekly`. |
| `retention_days` | integer | `14` | How long local and remote backup artifacts are kept before deletion or lifecycle expiry. Range: 1..—. |
| `include_uploads` | boolean | `true` | Include the WordPress uploads directory in the archive. Disabling it requires a separate media backup. |
| `destination` | string | `"local"` | Where artifacts are stored after the local run: local disk, an S3-compatible bucket or a remote host. One of: `local`, `s3`, `remote`. |
| `s3_bucket` | string | `""` | Bucket used when destination is s3, for example s3://agency-backups/atelier-store/. |
| `s3_prefix` | string | `"backups/"` | Key prefix inside the bucket. Keep one prefix per client/site. |
| `notify_email` | string | `""` | Address alerted when a scheduled backup fails or retention cleanup removes artifacts. |

### Presets

- **default** — Default — inherits all defaults.

## `blocks` — Agency Gutenberg Blocks

Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from block.json with server-side rendering and shared editor conventions.

| | |
| --- | --- |
| Category | design |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Register the agency/hero, agency/feature-grid and agency/cta blocks. |
| `category` | string | `"agency"` | Slug of the editor category used by all three blocks. The category is registered automatically. |
| `load_styles` | boolean | `true` | Register each block's style.css for the front end and editor. Disable when the theme owns all block styling. |

### Presets

- **default** — Default — inherits all defaults.

## `cdn` — CDN & Cache Purging

Edge cache integration: Cloudflare/Fastly/custom purges on content changes, extra response headers and a preview cache-bypass cookie.

| | |
| --- | --- |
| Category | performance |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `cloudflare` (Cloudflare) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable purge triggers, response headers and cache-bypass handling. |
| `provider` | string | `"none"` | Purge API to call. Use none when purging is handled at the edge or by another plugin. One of: `none`, `cloudflare`, `fastly`, `custom`. |
| `zone_id` | string | `""` | Cloudflare zone ID, or Fastly service ID for surrogate-key and purge-all requests. |
| `api_token` | string | `""` | Cloudflare API token or Fastly API key. Read with agency_setting() so AGENCY_CDN_API_TOKEN overrides it. Never printed or logged. **Sensitive — use an environment variable.** Env: `AGENCY_CDN_API_TOKEN`. |
| `purge_on_post_save` | boolean | `true` | Purge the post URL, home URL and post-type archive when a published public post is saved. |
| `purge_on_comment` | boolean | `false` | Purge the commented post when a comment becomes approved. |
| `purge_on_plugin_update` | boolean | `false` | Request a full cache purge after plugin, theme or core updates. |
| `custom_purge_url` | string | `""` | Endpoint receiving a JSON POST for the custom provider. It should accept urls, tags and purge_everything. |
| `cache_bypass_cookie` | string | `"agency_bypass"` | Cookie name that marks a request as uncacheable. The edge must be configured to honour it; the block also sends no-store headers. |
| `headers` | object | `{}` | Map of header name to value added to origin responses. Protected transport headers and Set-Cookie are ignored. |

### Presets

- **default** — Default — inherits all defaults.
- **cloudflare** — Cloudflare: Cloudflare purges on content and comments, full purge after updates. Overrides: `provider="cloudflare"`, `purge_on_post_save=true`, `purge_on_comment=true`, `purge_on_plugin_update=true`

## `comments` — Comment Policy

Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu.

| | |
| --- | --- |
| Category | content |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `open` (Open), `closed` (Closed) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the comment policy block on or off without removing it from the composition. |
| `disable_comments` | boolean | `false` | Close comments on all posts and pages while leaving existing comments in the database. |
| `close_after_days` | integer | `30` | Automatically close comments on posts older than this many days. Set to 0 to keep the post's own discussion setting. Range: 0..—. |
| `remove_author_url` | boolean | `true` | Remove the website field from the front-end comment form. Stored URLs are retained but no longer shown in the form. |
| `disable_pings` | boolean | `true` | Close pingbacks and trackbacks on all content. |
| `hide_existing` | boolean | `false` | Hide existing comments and comment counts on the front end without deleting any data. |
| `disable_comments_admin_menu` | boolean | `false` | Remove the Comments item from wp-admin. Useful when comments are fully disabled. |

### Presets

- **open** — Open: Standard WordPress discussion: comments and pings stay open, website fields remain. Overrides: `disable_comments=false`, `close_after_days=0`, `remove_author_url=false`, `disable_pings=false`, `hide_existing=false`, `disable_comments_admin_menu=false`
- **closed** — Closed: Close comments and pings, hide existing discussion and remove the admin menu. Overrides: `disable_comments=true`, `close_after_days=0`, `remove_author_url=true`, `disable_pings=true`, `hide_existing=true`, `disable_comments_admin_menu=true`

## `commerce` — Commerce Services

Reusable storefront domain layer: catalogue queries and filters, money formatting, cart mutations, coupons, wishlist, customer authentication, checkout state, orders and address book. Every behaviour is a typed setting or filter.

| | |
| --- | --- |
| Category | commerce |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, woocommerce |
| Requires plugins | woocommerce |
| Composer | — |
| Presets | `default` (Default), `storefront` (Storefront), `marketplace` (Marketplace), `membership` (Membership), `minimal` (Minimal) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `recently_viewed_enabled` | boolean | `true` | Keep at most 15 product IDs in the first-party WooCommerce session cookie and render recent product sections. |
| `enabled` | boolean | `true` | Load the commerce domain layer, REST routes and optional shortcodes. |
| `enqueue_assets` | boolean | `true` | Enqueue the progressive-enhancement script and utility stylesheet on storefront requests. |
| `enable_shortcodes` | boolean | `true` | Expose [agency_commerce_*] shortcodes so any theme or pattern can render a section without writing PHP. |
| `rest_enabled` | boolean | `true` | Register the agency/v1 cart, wishlist, auth, account, checkout and catalogue routes. |
| `store_currency` | string | `""` | ISO 4217 code used for formatting when it differs from the WooCommerce currency. Leave empty to follow WooCommerce. |
| `price_decimals` | integer | `2` | Number of decimal places used by the reusable money formatter. Range: 0..4. |
| `price_decimal_separator` | string | `"."` | Character placed before the decimal digits, for example a comma in many European locales. |
| `price_thousand_separator` | string | `","` | Character grouping thousands. Use an empty string to disable grouping. |
| `price_display_mode` | string | `"auto"` | auto follows the WooCommerce tax display setting. incl and excl are explicit for catalogue summaries. One of: `auto`, `incl`, `excl`. |
| `catalog_page_size` | integer | `12` | Default number of products returned by catalogue queries and grids. Range: 1..100. |
| `low_stock_threshold` | integer | `3` | Quantity at or below which a product badge says how many are left. Set 0 to disable the badge. Range: 0..100. |
| `product_image_ratio` | string | `"4 / 3"` | Default media ratio passed to product cards and product detail galleries. One of: `4 / 3`, `1 / 1`, `4 / 5`, `3 / 4`, `16 / 9`. |
| `enable_reviews` | boolean | `true` | Expose review summaries through the commerce templates and show review sections when the product has reviews. |
| `enable_wishlist` | boolean | `true` | Allow logged-in customers and guests to save products through the wishlist service and REST route. |
| `wishlist_storage` | string | `"user_meta"` | user_meta persists per customer. session uses the WooCommerce session where available and falls back to a signed guest cookie. One of: `user_meta`, `session`. |
| `wishlist_max_items` | integer | `50` | Maximum number of saved product ids per customer. Set 0 to disable new saves. Range: 0..500. |
| `wishlist_ttl_days` | integer | `30` | Days a guest wishlist survives before the cookie token and transient expire. Range: 1..365. |
| `cart_page` | string | `"cart"` | WooCommerce page slug used for cart links. Leave the default when the standard Woo pages are installed. |
| `checkout_page` | string | `"checkout"` | WooCommerce page slug used for checkout links. |
| `account_page` | string | `"my-account"` | WooCommerce page slug used for login, registration and customer account links. |
| `shop_page` | string | `"shop"` | Catalogue landing page slug used by filters, breadcrumbs and empty states. |
| `add_to_cart_redirect` | string | `"none"` | Where the progressive enhancement script sends the customer after a successful add. none keeps the current page and updates the mini cart. One of: `none`, `cart`, `checkout`, `url`. |
| `add_to_cart_redirect_url` | string | `""` | Absolute or relative URL used when add_to_cart_redirect is url. Empty falls back to the current page. |
| `mini_cart_mode` | string | `"drawer"` | drawer opens the cart drawer component, page links to the cart page and none hides the mini cart trigger. One of: `drawer`, `page`, `none`. |
| `free_shipping_threshold` | number | `0` | Subtotal at which the cart progress message says shipping is free. Set 0 to hide the progress message. Range: 0..—. |
| `coupons_enabled` | boolean | `true` | Allow the cart service and REST route to apply and remove coupon codes. |
| `checkout_guest` | boolean | `true` | Allow signed-out customers to submit checkout. Turn off for membership and B2B stores. |
| `checkout_terms_page` | string | `""` | Optional page slug linked from the checkout terms checkbox. Empty falls back to the WooCommerce terms page setting. |
| `checkout_phone_required` | boolean | `false` | Make the billing phone field required in the checkout field map and validation. |
| `checkout_newsletter_opt_in` | boolean | `false` | Show an optional marketing consent field in the checkout field map. |
| `auth_allow_registration` | boolean | `true` | Allow the registration service when WordPress registration is also open. |
| `auth_require_terms` | boolean | `true` | Require the terms checkbox on registration and expose the terms URL to the auth section. |
| `auth_min_password_length` | integer | `8` | Minimum number of characters accepted by the registration and password reset services. Range: 6..72. |
| `auth_login_redirect` | string | `""` | Relative or absolute destination after login. Empty uses the account page. |
| `auth_logout_redirect` | string | `""` | Relative or absolute destination after logout. Empty uses the site home page. |
| `auth_rate_limit` | integer | `10` | Maximum login, registration and password-reset attempts per IP in the rate-limit window. Range: 1..1000. |
| `auth_rate_window` | integer | `300` | Length of the fixed rate-limit window for authentication attempts. Range: 10..86400. |
| `catalog_filters` | array | `["category","price","rating","stock","attribute"]` | Filter groups exposed by the filter service and the product-filters section. Unknown values are ignored. |
| `footer_menu_location` | string | `"footer"` | Navigation menu location rendered as footer columns. Leave empty to rely on the component's JSON columns. |
| `footer_legal_menu_location` | string | `"legal"` | Navigation menu location rendered as the footer legal row. |
| `delivery_note` | string | `"Free delivery over {threshold}"` | Product-level delivery line. {threshold} is replaced by the formatted free-shipping threshold. Leave empty to hide. |
| `returns_note` | string | `"30-day returns"` | Trust note shown in product detail sections. Leave empty to hide. |
| `dispatch_note` | string | `"Dispatches in 1–2 business days"` | Dispatch expectation shown in product detail sections. Leave empty to hide. |
| `announcement_enabled` | boolean | `false` | Render the announcement section when the shortcode or template is used. |
| `announcement_text` | string | `"Free delivery on orders over {threshold}"` | Message for the announcement section. {threshold} is replaced by the formatted free-shipping threshold. |
| `announcement_label` | string | `"Shop the collection"` | Visible label for the announcement link. Leave empty to show the message only. |
| `announcement_url` | string | `""` | Destination for the announcement link. Empty uses the shop page. |
| `announcement_tone` | string | `"contrast"` | Colour treatment for the announcement bar. One of: `contrast`, `action`, `sale`, `success`, `warning`, `soft`, `outline`. |

### Presets

- **default** — Default: Standard WooCommerce storefront with guest checkout, drawer mini cart and reviews. — inherits all defaults.
- **storefront** — Storefront: Balanced direct-to-consumer defaults: drawer cart, guest checkout, wishlist and reviews. Overrides: `mini_cart_mode="drawer"`, `checkout_guest=true`, `enable_reviews=true`, `enable_wishlist=true`, `catalog_page_size=12`
- **marketplace** — Marketplace: Denser catalogue with square media, a larger page size and a visible wishlist. Overrides: `product_image_ratio="1 / 1"`, `catalog_page_size=24`, `enable_wishlist=true`, `mini_cart_mode="drawer"`
- **membership** — Membership: Accounts-first store: no guest checkout, terms required and a persistent wishlist. Overrides: `checkout_guest=false`, `auth_require_terms=true`, `wishlist_storage="user_meta"`, `enable_wishlist=true`
- **minimal** — Minimal: Catalogue-first store with a page mini cart, no wishlist and no reviews. Overrides: `mini_cart_mode="page"`, `enable_wishlist=false`, `enable_reviews=false`, `catalog_page_size=16`

## `components` — Agency UI Components

A theme-agnostic, token-driven component package with 74 shadcn-style components, responsive layouts and storefront patterns, tunable props and per-client presets. Every component is a PHP renderer, a dynamic Gutenberg block and a scoped stylesheet.

| | |
| --- | --- |
| Category | design |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `editorial` (Editorial), `luxury` (Luxury), `playful` (Playful), `compact` (Compact), `dark` (Dark) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Load the component registry, renderer, styles and Gutenberg blocks. |
| `enable_blocks` | boolean | `true` | Register one dynamic block per component (agency-ui/button, agency-ui/card, ...). Disable when only the PHP helper is used. |
| `category` | string | `"agency-ui"` | Slug of the Gutenberg category used by all component blocks. The category is registered automatically. |
| `theme_preset` | string | `"inherit"` | Starting personality for the component layer. inherit keeps the theme.json palette untouched. Individual values can still be overridden with the settings below or CSS variables. One of: `inherit`, `neutral`, `editorial`, `warm`, `luxury`, `playful`, `contrast`, `dark`. |
| `color_mode` | string | `"light"` | light follows the theme palette, dark forces the dark semantic layer, auto follows prefers-color-scheme. One of: `light`, `dark`, `auto`. |
| `density` | string | `"comfortable"` | Control heights, padding and gaps across every component. compact suits dashboards and dense commerce tables. One of: `comfortable`, `compact`, `spacious`. |
| `radius_scale` | string | `"inherit"` | Global corner treatment. inherit uses the theme.json radius tokens. pill rounds every control and surface. One of: `inherit`, `sharp`, `soft`, `rounded`, `pill`. |
| `accent_color` | string | `""` | Optional CSS colour for --agency-ui-color-action. Empty inherits the theme primary colour. |
| `accent_hover_color` | string | `""` | Optional hover colour for --agency-ui-color-action-hover. Empty derives from accent_color or the theme. |
| `surface_color` | string | `""` | Optional CSS colour for --agency-ui-color-surface. Empty inherits the theme base colour. |
| `text_color` | string | `""` | Optional CSS colour for --agency-ui-color-text. Empty inherits the theme contrast colour. |
| `font_family` | string | `""` | Optional CSS font stack for --agency-ui-font-body. Empty inherits the theme body font. |
| `heading_font_family` | string | `""` | Optional CSS font stack for --agency-ui-font-display. Empty inherits the theme display font. |
| `motion` | string | `"full"` | full keeps component transitions, reduced shortens them, none removes them. prefers-reduced-motion is always respected. One of: `full`, `reduced`, `none`. |
| `load_styles` | boolean | `true` | Register the shared token layer and component stylesheets. Disable when the theme provides the complete component CSS. |
| `load_mode` | string | `"per-component"` | per-component enqueues only the stylesheets used on a request. bundle concatenates every component stylesheet into one inline block for the fewest requests; it is a large payload, so prefer per-component for normal sites. One of: `per-component`, `bundle`. |
| `editor_preview` | boolean | `true` | Render live server-side previews inside the Gutenberg editor. Disable when the REST block renderer endpoint is locked down. |

### Presets

- **default** — Default: Inherit the active theme palette with comfortable density and theme corner radii. — inherits all defaults.
- **editorial** — Editorial: Serif display type, tighter radii and calm spacing for magazines, publishers and content-led brands. Overrides: `theme_preset="editorial"`
- **luxury** — Luxury: Sharp geometry, display serif headings and restrained motion for premium and boutique storefronts. Overrides: `theme_preset="luxury"`, `motion="reduced"`
- **playful** — Playful: Rounded, high-energy controls for consumer, kids, food and lifestyle brands. Overrides: `theme_preset="playful"`
- **compact** — Compact: Dense controls and tables for dashboards, admin surfaces and B2B ordering. Overrides: `density="compact"`, `radius_scale="sharp"`
- **dark** — Dark: Dark semantic layer for night-mode storefronts and dashboards. Overrides: `color_mode="dark"`

## `consent` — Consent Banner

Accessible cookie consent banner with category preferences, a cookie/localStorage store, a window.agencyConsent API and script deferral by category.

| | |
| --- | --- |
| Category | marketing |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `simple` (Simple), `gdpr` (GDPR) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `position` | string | `"bottom"` | Where the consent dialog appears on the page. One of: `bottom`, `bottom-left`, `bottom-right`, `center`. |
| `theme` | string | `"light"` | Color scheme for the banner. Auto follows prefers-color-scheme. One of: `light`, `dark`, `auto`. |
| `title` | string | `"Cookies"` | Heading announced by assistive technology and shown above the message. |
| `message` | string | `"We use cookies to run this site and, with your permission, to understand how it is used. You can change your choice at any time."` | Plain-text explanation of cookie use. Line breaks are preserved. |
| `accept_label` | string | `"Accept all"` | Text for the button that enables every optional category. |
| `reject_label` | string | `"Reject optional"` | Text for the button that keeps every optional category disabled. |
| `preferences_label` | string | `"Preferences"` | Text for the button that reveals per-category controls. |
| `policy_url` | string | `"/privacy-policy/"` | Link shown in the banner. Relative paths are allowed. |
| `require_explicit` | boolean | `false` | Show category toggles and a save button by default instead of only accept/reject actions. |
| `categories` | array | `["necessary","analytics","marketing"]` | Categories offered in the banner. necessary is always required; analytics and marketing may be toggled. |
| `cookie_name` | string | `"agency_consent"` | Name of the first-party cookie storing the consent record. |
| `expiry_days` | integer | `180` | How long the consent cookie and localStorage mirror remain valid before the banner appears again. Range: 1..730. |

### Presets

- **simple** — Simple: Accept/reject banner with optional preferences, suitable for low-risk marketing sites. Overrides: `require_explicit=false`, `categories=["necessary","analytics","marketing"]`
- **gdpr** — GDPR: Explicit category choice with a save action and no pre-selected optional categories. Overrides: `require_explicit=true`, `categories=["necessary","analytics","marketing"]`

## `core` — Agency Core

Foundation block: runtime helpers, a health endpoint, a block inspector and persisted client settings in wp-admin. Every composition includes it.

| | |
| --- | --- |
| Category | foundation |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | — |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `locked-down` (Locked down) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `brand_name` | string | `"Agency"` | Shown in the block inspector and used as the default mail sender name. |
| `support_email` | string | `""` | Optional address shown in the block inspector. |
| `health_endpoint` | boolean | `true` | Expose GET /wp-json/agency/v1/health with a non-sensitive liveness payload. |
| `modules_endpoint` | boolean | `false` | Expose the enabled block manifest at GET /wp-json/agency/v1/modules. Requires manage_options. |
| `admin_panel` | boolean | `true` | Add a read-only Agency Blocks screen under Tools. |

### Presets

- **default** — Default — inherits all defaults.
- **locked-down** — Locked down: Health only, no module manifest, no admin inspector. Overrides: `modules_endpoint=false`, `admin_panel=false`

## `crm-webhooks` — CRM Webhooks

Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, background retries and a private delivery log.

| | |
| --- | --- |
| Category | integration |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Dispatch outbound webhooks. Leave off until at least one endpoint and secret are configured. |
| `endpoints` | array | `[]` | Array of {url, secret, events, headers?} objects. Secrets are masked by the CLI and are never logged or written to delivery logs. **Sensitive — use an environment variable.** |
| `events` | array | `["order.created","order.status_changed","user.registered","form.submitted","post.published"]` | Global allowlist. An event is emitted only when it is listed here and subscribed to by an endpoint. |
| `timeout` | integer | `10` | Seconds allowed for each delivery request. Range: 1..60. |
| `retries` | integer | `3` | Retry attempts after the initial delivery fails. Range: 0..10. |
| `retry_delay` | integer | `300` | Base delay in seconds. Each retry doubles the delay: 300, 600, 1200 and so on, capped at six hours. Range: 30..—. |
| `signing_header` | string | `"X-Agency-Signature"` | Header name carrying the HMAC-SHA256 signature. Custom endpoint headers cannot override it. |
| `user_agent` | string | `"AgencyWebhooks/1.0"` | User-Agent sent with every delivery so receivers can identify the source. |
| `log_retention_days` | integer | `14` | Delete webhook delivery log entries older than this many days. Range: 1..—. |

### Presets

- **default** — Default — inherits all defaults.

## `diagnostics` — Diagnostics

Read-only Tools diagnostics, a capability-gated REST report, debug.log tailing and Site Health tests for HTTPS, debug mode, object cache and cron.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the diagnostics block on or off without removing it from the composition. |
| `admin_page` | boolean | `true` | Add a read-only Diagnostics screen under Tools. |
| `system_info` | boolean | `true` | Show PHP, WordPress, database, theme, disk, cron and block manifest details. |
| `log_tail` | boolean | `true` | Show the end of debug.log on the admin page after a capability and nonce check. |
| `log_lines` | integer | `100` | Number of debug.log lines to display, from 10 to 1000. Range: 10..1000. |
| `slow_hooks` | boolean | `false` | Record approximate hook timings while the Diagnostics screen loads and show the slowest hooks. |
| `health_checks` | boolean | `true` | Add Site Health tests for HTTPS, debug mode, object cache and WP-Cron. |

### Presets

- **default** — Default — inherits all defaults.

## `email` — Email Delivery

SMTP configuration, sender filters, optional email suppression, return-path handling and a capped recipients/subject log with admin misconfiguration notices.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `local` (Local Mailpit), `production` (Production SMTP) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `smtp_enabled` | boolean | `false` | Send mail through the configured SMTP server instead of PHP mail(). Env: `AGENCY_EMAIL_SMTP_ENABLED`. |
| `host` | string | `"mailpit"` | SMTP server hostname. The local stack uses the mailpit service name. Env: `AGENCY_EMAIL_HOST`. |
| `port` | integer | `1025` | SMTP port. Local Mailpit uses 1025; production typically uses 587 (TLS) or 465 (SSL). Range: 1..65535. Env: `AGENCY_EMAIL_PORT`. |
| `encryption` | string | `"none"` | SMTP encryption mode. none also disables opportunistic STARTTLS so local Mailpit works reliably. One of: `none`, `tls`, `ssl`. Env: `AGENCY_EMAIL_ENCRYPTION`. |
| `username` | string | `""` | SMTP username. Leave empty for anonymous relays such as local Mailpit. Env: `AGENCY_EMAIL_USERNAME`. |
| `password` | string | `""` | SMTP password. Prefer the AGENCY_EMAIL_PASSWORD environment variable; values in the generated config are visible to anyone who can read it. **Sensitive — use an environment variable.** Env: `AGENCY_EMAIL_PASSWORD`. |
| `from_email` | string | `""` | Envelope and visible From address for all site mail. Leave empty to use WordPress's default. Env: `AGENCY_EMAIL_FROM_EMAIL`. |
| `from_name` | string | `""` | Visible From name for all site mail. Leave empty to use WordPress's default. Env: `AGENCY_EMAIL_FROM_NAME`. |
| `disable_emails` | boolean | `false` | Short-circuit every wp_mail() call. Useful on staging clones that must never contact real people. |
| `log_emails` | boolean | `true` | Keep a capped log of recipients and subjects in the agency_email_log option. Bodies are never logged. |
| `return_path` | boolean | `true` | Use the configured From address as the PHPMailer Sender/Return-Path when one is set. |

### Presets

- **local** — Local Mailpit: Send everything to the local Mailpit container and keep a metadata log. Overrides: `smtp_enabled=true`, `host="mailpit"`, `port=1025`, `encryption="none"`, `username=""`, `password=""`, `log_emails=true`, `return_path=true`
- **production** — Production SMTP: STARTTLS on port 587 with credentials from AGENCY_EMAIL_PASSWORD. Fill host, username and from address per client. Overrides: `smtp_enabled=true`, `host=""`, `port=587`, `encryption="tls"`, `username=""`, `password=""`, `log_emails=false`, `return_path=true`

## `email-agent-premium` — Email Agent Premium

Connect tenant-isolated premium email intelligence, reports, campaigns, experiments and approved sending to the Python email_agent_premium service.

| | |
| --- | --- |
| Category | marketing |
| Agent tier | premium |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, marketing-data, woocommerce |
| Conflicts | email-automation |
| Requires plugins | woocommerce |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Allow configured premium integration; dashboard enablement is also required. Env: `AGENCY_EMAIL_AGENT_PREMIUM_ENABLED`. |
| `service_url` | string | `""` | Credential-free HTTPS base URL of the separately deployed Python premium service. Env: `AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL`. |
| `tenant_id` | string | `""` | Fixed tenant assigned to this WordPress site; never supplied by browser commands. Env: `AGENCY_EMAIL_AGENT_PREMIUM_TENANT_ID`. |
| `operator_token` | string | `""` | Site-specific server-only operator token for the assigned Python tenant. **Sensitive — use an environment variable.** Env: `AGENCY_EMAIL_AGENT_PREMIUM_OPERATOR_TOKEN`. |
| `snapshot_token` | string | `""` | Independent random token of at least 32 bytes for this site’s normalized source feed. **Sensitive — use an environment variable.** Env: `AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN`. |
| `complete_email_ledger` | boolean | `false` | Assert true only after confirming every marketing sender records messages in this site ledger; otherwise premium frequency-dependent sending is blocked. |
| `record_limit` | integer | `5000` | Maximum records per stream; larger datasets return an explicit failure, never partial complete coverage. Range: 10..20000. |
| `history_days` | integer | `180` | Days of WooCommerce order and retained email/event history exposed to the premium service. Range: 14..3650. |
| `capture_browse_events` | boolean | `false` | Capture signed-in product views only with marketing email opt-in and explicit marketing cookie consent. |

## `email-automation` — Email Automation

Client-owned email content, template design and sequence editor with versioned publishing and authenticated deterministic delivery (runtime profile email/2).

| | |
| --- | --- |
| Category | marketing |
| Agent tier | one-time |
| Type | mu-plugin |
| Version | 0.4.0 |
| Requires | core, email, marketing-data |
| Conflicts | email-agent-premium |
| Requires plugins | — |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable the email service; editor-published packages also require dashboard activation. |
| `package_path` | string | `""` | Legacy private canonical source / initial editor seed. Dashboard bundle imports do not require this path. |
| `postal_address` | string | `""` | Real business postal address required for commercial emails. |
| `inactivity_delay_seconds` | integer | `3600` | Seconds without authenticated cart or checkout activity before entering a recovery sequence. Range: 1..2592000. |
| `timezone` | string | `""` | IANA timezone for quiet hours, date formatting and daily derivation. Empty uses the WordPress site timezone. |
| `global_cap_count` | integer | `0` | Maximum marketing emails per customer per cap window across workflows that set frequency.respect_global_cap. 0 disables the cap. Sends over the cap are deferred, not dropped. Range: 0..50. |
| `global_cap_days` | integer | `7` | Length of the global cap window in days. Range: 1..30. |
| `quiet_hours_start` | string | `""` | Start of the daily window in the store timezone in which marketing sends are deferred to the window end. Empty disables quiet hours. |
| `quiet_hours_end` | string | `""` | End of the quiet window; may be earlier than the start to cross midnight. |

## `forms` — Forms

Accessible contact forms with REST and no-JS submission paths, nonce and signed-token protection, rate limiting, honeypot, private submission storage and retention cleanup.

| | |
| --- | --- |
| Category | marketing |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `minimal` (Minimal) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `recipients` | array | `[]` | Email addresses that receive submissions. Falls back to the WordPress admin email when empty. |
| `from_email` | string | `""` | Optional From address for form notifications. The site's configured sender is used when empty. |
| `subject_prefix` | string | `"[Website]"` | Prefix added to every notification subject, for example [Website]. |
| `honeypot` | boolean | `true` | Include a visually hidden field that must remain empty. Bots that fill it receive a fake success response. |
| `rate_limit` | integer | `5` | Maximum submissions allowed from one IP address in the rate window. Range: 1..100. |
| `rate_window` | integer | `600` | Length of the fixed rate-limit window in seconds. Defaults to ten minutes. Range: 60..—. |
| `store_submissions` | boolean | `true` | Save validated submissions to the private agency_submission post type so nothing is lost if email fails. |
| `retention_days` | integer | `90` | Days to keep stored submissions before the daily cleanup task permanently deletes them. Range: 1..—. |
| `success_message` | string | `"Thanks — we will be in touch."` | Message shown after a valid submission. |
| `allowed_fields` | array | `["name","email","phone","company","message","consent"]` | Fields rendered and accepted by the form. Supported values: name, email, phone, company, message, consent. |
| `min_message_length` | integer | `10` | Minimum characters required in the message field. Set 0 to disable the check. Range: 0..—. |

### Presets

- **default** — Default: Full contact form, stored submissions and a 90-day retention window. — inherits all defaults.
- **minimal** — Minimal: Name, email, message and consent only, with no database storage. Overrides: `allowed_fields=["name","email","message","consent"]`, `store_submissions=false`, `min_message_length=5`

## `headless` — Headless Delivery

CORS, menu and block delivery, preview links, cache tags and signed revalidation for Next.js, Expo and other decoupled front ends.

| | |
| --- | --- |
| Category | integration |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `strict` (Strict) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable headless CORS, delivery routes, preview links, cache tags and revalidation. |
| `allowed_origins` | array | `["http://localhost:3000"]` | Exact browser origins allowed to read REST responses. Wildcards are ignored. |
| `allow_credentials` | boolean | `false` | Send Access-Control-Allow-Credentials when the request origin exactly matches the allowlist. |
| `expose_menus` | boolean | `true` | Register GET /wp-json/agency/v1/menus for classic menu locations or wp_navigation posts. |
| `expose_blocks` | boolean | `true` | Register GET /wp-json/agency/v1/blocks for allowed block names and parsed block attributes. |
| `preview_url` | string | `""` | Front-end preview route. WordPress preview links and disabled front-end redirects point here. |
| `storefront_base_url` | string | `""` | Public https:// origin of the headless storefront, with no path, query or fragment (for example https://shop.example.com). Product feeds such as Pinterest swap each product link's origin to this one. Invalid values are ignored. Env: `AGENCY_HEADLESS_STOREFRONT_BASE_URL`. |
| `enable_preview` | boolean | `true` | Append id, slug, type and preview=true to preview links when preview_url is set. |
| `revalidate_url` | string | `""` | Absolute front-end webhook that receives signed JSON when a published post changes. |
| `revalidate_secret` | string | `""` | HMAC-SHA256 secret used to sign revalidation payloads. Revalidation is skipped when empty. **Sensitive — use an environment variable.** Env: `AGENCY_HEADLESS_REVALIDATE_SECRET`. |
| `revalidate_on_save` | boolean | `true` | Send signed, non-blocking revalidation requests when published posts are saved. |
| `cache_tags` | boolean | `true` | Include post, type, slug and site cache tags in revalidation and the X-Agency-Cache-Tags header. |
| `disable_frontend` | boolean | `false` | Redirect anonymous front-end requests to preview_url, or return 404 when preview_url is empty. |

### Presets

- **default** — Default — inherits all defaults.
- **strict** — Strict: No credentialed CORS, menus only, no block endpoint, and signed revalidation kept on. Overrides: `allow_credentials=false`, `expose_menus=true`, `expose_blocks=false`, `enable_preview=true`, `revalidate_on_save=true`, `cache_tags=true`, `disable_frontend=false`

## `maintenance` — Maintenance Mode

Serves a branded maintenance response with administrator, IP allowlist, bypass-cookie and feed exemptions plus optional automatic expiry.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Serve the maintenance response to visitors. Disabled by default. |
| `title` | string | `"Temporarily offline"` | Heading shown on the maintenance page. |
| `message` | string | `"We are performing scheduled maintenance. Please check back soon."` | Body copy shown on the maintenance page. Basic HTML is allowed. |
| `allow_admins` | boolean | `true` | Let users with manage_options bypass maintenance mode. |
| `allowed_ips` | array | `[]` | Client IP addresses that always bypass maintenance mode, for example QA or monitoring hosts. |
| `bypass_key` | string | `""` | Query key that grants a temporary bypass, for example ?preview=1. Treat it as a shared secret; rotating it invalidates existing cookies. |
| `status_code` | integer | `503` | Response status for the maintenance page. 503 is recommended; 307 is available for proxy-driven temporary redirects. One of: `503`, `307`. |
| `end_time` | string | `""` | Optional ISO 8601 or strtotime-compatible date/time. Maintenance stops automatically at this instant. |
| `allow_feeds` | boolean | `false` | Let feed requests through while the rest of the site is in maintenance mode. |

### Presets

- **default** — Default — inherits all defaults.

## `marketing-data` — Customer Marketing History

Durable email engagement records, signed Resend callbacks, customer histories and delegated marketing access. Also the tier-neutral email engine: consent, suppression, cart/checkout activity and order-time signals (EmailCustomerSignals) used by both email tiers.

| | |
| --- | --- |
| Category | marketing |
| Agent tier | engine |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `resend_api_key` | string | `""` | Optional API delivery with correlated engagement events; blank preserves SMTP. **Sensitive — use an environment variable.** Env: `AGENCY_MARKETING_DATA_RESEND_API_KEY`. |
| `webhook_secret` | string | `""` | Per-site whsec_ secret for signature verification. **Sensitive — use an environment variable.** Env: `AGENCY_MARKETING_DATA_WEBHOOK_SECRET`. |
| `bridge_secret` | string | `""` | HMAC secret a headless storefront server uses to sign agency-marketing/v1 events, notify-me and product-view requests. Blank turns the signed routes off. Prefer Agency Agents → Setup → Email → Generate bridge secret. **Sensitive — use an environment variable.** Env: `AGENCY_MARKETING_DATA_BRIDGE_SECRET`. |
| `tracking_state` | string | `"unknown"` | Declare enabled only after configuring provider open/click tracking. One of: `enabled`, `disabled`, `unknown`. |

## `mcp` — MCP Integration

Defensive integration with the official WordPress MCP Adapter: discovery, status, allowlisting and auth guards without reimplementing MCP.

| | |
| --- | --- |
| Category | ai |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, ai-abilities |
| Requires plugins | mcp-adapter |
| Composer | — |
| Presets | `default` (Default), `readonly` (Read only) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable MCP discovery, guards and admin status. The adapter plugin still has to be active. |
| `server_name` | string | `"agency"` | Public server name shown to MCP clients and on the status screen. |
| `expose_abilities` | array | `[]` | Allowlist of ability names. An empty list means every registered agency ability. |
| `require_auth` | boolean | `true` | Reject unauthenticated requests to the configured MCP endpoint before the adapter handles them. |
| `allowed_roles` | array | `["administrator","editor"]` | WordPress roles allowed to use the MCP endpoint. Empty means manage_options only. |
| `transport` | string | `"http"` | Documented transport preference. HTTP is used by the discovery endpoint; stdio is for local CLI agents. One of: `http`, `stdio`. |
| `endpoint` | string | `"/wp-json/agency/v1/mcp"` | Public path of the MCP transport and read-only discovery route. |
| `announce` | boolean | `true` | Fire agency_mcp_announce with a non-sensitive status payload once the block initialises. |

### Presets

- **default** — Default — inherits all defaults.
- **readonly** — Read only: Administrator-only access to the read abilities (content and product catalog), with no readiness announcement. Overrides: `enabled=true`, `require_auth=true`, `allowed_roles=["administrator"]`, `expose_abilities=["agency/site-info","agency/content-summary","agency/search-content","agency/read-post","agency/search-products","agency/get-product"]`, `announce=false`

## `media` — Media Pipeline

Controls image quality, large-image scaling, generated sizes, custom image sizes, alt-text advisories and opt-in WebP output.

| | |
| --- | --- |
| Category | content |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `optimized` (Optimized) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the media pipeline on or off without removing it from the composition. |
| `jpeg_quality` | integer | `82` | Quality used when WordPress writes JPEG images. Higher values produce larger files. Range: 40..100. |
| `big_image_threshold` | integer | `2560` | Pixel dimension above which WordPress scales an uploaded image. Set to 0 to keep the WordPress default. Range: 0..—. |
| `disable_scaling` | boolean | `false` | Disable WordPress's automatic scaling of very large uploads. Overrides the threshold when enabled. |
| `enforce_alt_text` | boolean | `false` | Show an admin notice when a post's featured image is missing alternative text. This is advisory and never blocks saving. |
| `image_sizes` | array | `[]` | Additional image sizes to register, as objects with name, width, height and crop. |
| `disable_generated_sizes` | boolean | `false` | Stop WordPress from creating intermediate image sizes. Enable only when the theme and editors use original or custom sizes. |
| `convert_webp` | boolean | `false` | Ask the image editor to write WebP versions where supported. Requires GD or Imagick with WebP support. |

### Presets

- **default** — Default — inherits all defaults.
- **optimized** — Optimized: Lower JPEG quality, a smaller scaling threshold, WebP output where supported and no intermediate sizes. Overrides: `jpeg_quality=80`, `big_image_threshold=2048`, `convert_webp=true`, `disable_generated_sizes=true`

## `multilingual` — Multilingual Helpers

Lightweight locale routing, hreflang output, a language switcher shortcode and optional first-visit browser-language redirect. Not a translation engine.

| | |
| --- | --- |
| Category | content |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Enable hreflang, the language switcher and optional locale redirects. |
| `default_locale` | string | `"en_US"` | WordPress-style locale used for x-default and as the fallback when no cookie or query value is present. |
| `locales` | array | `[]` | Array of {locale,label,url?} objects. The URL must point at the equivalent page in that locale; it is required for hreflang output. |
| `hreflang` | boolean | `true` | Print alternate hreflang links and an x-default link in wp_head. |
| `browser_redirect` | boolean | `false` | On the first visit to the front page, redirect to a configured locale matching Accept-Language and remember it in a cookie. Never redirects when the cookie is present. |
| `cookie_name` | string | `"agency_lang"` | Cookie that remembers the visitor's selected locale. Must be a valid cookie name. |
| `switcher_style` | string | `"list"` | Default rendering for [agency_language_switcher]. Can be overridden per shortcode with style="list\|dropdown". One of: `list`, `dropdown`. |

### Presets

- **default** — Default — inherits all defaults.

## `performance` — Front-End Performance

Trims WordPress front-end overhead: emoji and embed scripts, asset version queries, dashicons, jQuery Migrate, heartbeat and optional WooCommerce block CSS.

| | |
| --- | --- |
| Category | performance |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `safe` (Safe), `aggressive` (Aggressive) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the performance block on or off without removing it from the composition. |
| `disable_emojis` | boolean | `true` | Remove the WordPress emoji detection script, styles and resource hint. |
| `disable_embeds` | boolean | `true` | Remove oEmbed discovery links, host JavaScript and the public oEmbed REST route. |
| `remove_query_strings` | boolean | `false` | Strip the ver query argument from front-end script and style URLs. Leave off if a CDN or proxy relies on it for cache busting. |
| `disable_dashicons_frontend` | boolean | `true` | Dequeue the dashicons stylesheet on the front end for logged-out visitors. Logged-in users keep it for the admin bar. |
| `disable_jquery_migrate` | boolean | `true` | Remove jQuery Migrate from the front-end jQuery dependency chain. Admin and the editor are untouched. |
| `disable_heartbeat` | boolean | `false` | Remove the Heartbeat API on the front end. Admin and the editor keep heartbeat so autosave and post locking continue to work. |
| `heartbeat_interval` | integer | `60` | Heartbeat interval in seconds for admin screens and the editor. Values below 15 are raised to 15. Range: 15..—. |
| `add_preconnect` | array | `[]` | Absolute URLs added as preconnect and dns-prefetch resource hints, for example https://fonts.gstatic.com. |
| `cache_headers` | boolean | `true` | Send public cache headers with Vary: Cookie for anonymous HTML, a short cache for product search, and no-store for logged-in visitors, cart/checkout pages, cart or session cookies, cart query arguments, Authorization headers and responses that set a cookie. |
| `disable_woocommerce_blocks_css` | boolean | `false` | Dequeue WooCommerce Blocks styles outside cart and checkout. Only enable when the theme supplies equivalent styling. |

### Presets

- **safe** — Safe: Conservative defaults that keep query strings and the admin editor untouched. — inherits all defaults.
- **aggressive** — Aggressive: Also strips asset version queries, disables front-end heartbeat and removes WooCommerce block CSS. Overrides: `remove_query_strings=true`, `disable_heartbeat=true`, `heartbeat_interval=120`, `disable_dashicons_frontend=true`, `disable_jquery_migrate=true`, `disable_woocommerce_blocks_css=true`

## `pinterest-agent` — Pinterest Agent

One-time Pinterest launch workspace on pinterest-engine: the launch admin page, prepare/approve/publish launch commands, product-change follow-ups and the portable handoff.

| | |
| --- | --- |
| Category | integration |
| Agent tier | one-time |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, woocommerce, pinterest-engine |
| Conflicts | pinterest-agent-premium |
| Requires plugins | woocommerce |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `service_url` | string | `""` | Credential-free HTTPS origin for the Python agent. Env: `AGENCY_PINTEREST_AGENT_SERVICE_URL`. |
| `tenant_id` | string | `""` | Fixed tenant configured on the Python service. Env: `AGENCY_PINTEREST_AGENT_TENANT_ID`. |
| `viewer_token` | string | `""` | Independent server-only read token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_VIEWER_TOKEN`. |
| `operator_token` | string | `""` | Independent server-only command token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_OPERATOR_TOKEN`. |
| `feed_token` | string | `""` | Independent read-only product feed token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_FEED_TOKEN`. |
| `allow_loopback_service` | boolean | `false` | Allow an explicitly configured http://127.0.0.1, http://[::1] or http://localhost service_url (same-VPS agent). Every other origin must be HTTPS. Env: `AGENCY_PINTEREST_AGENT_ALLOW_LOOPBACK_SERVICE`. |

## `pinterest-agent-premium` — Pinterest Agent Premium

Connect the Pinterest Agent Premium Python service to merchant catalog, evidence, reports and individually approved publication.

| | |
| --- | --- |
| Category | integration |
| Agent tier | premium |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, woocommerce, pinterest-engine |
| Conflicts | pinterest-agent |
| Requires plugins | woocommerce |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `service_url` | string | `""` | Credential-free HTTPS origin for the Python agent. Env: `AGENCY_PINTEREST_AGENT_PREMIUM_SERVICE_URL`. |
| `tenant_id` | string | `""` | Fixed tenant configured on the Python service. Env: `AGENCY_PINTEREST_AGENT_PREMIUM_TENANT_ID`. |
| `viewer_token` | string | `""` | Independent server-only read token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_PREMIUM_VIEWER_TOKEN`. |
| `operator_token` | string | `""` | Independent server-only command token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_PREMIUM_OPERATOR_TOKEN`. |
| `feed_token` | string | `""` | Independent read-only product feed token. **Sensitive — use an environment variable.** Env: `AGENCY_PINTEREST_AGENT_PREMIUM_FEED_TOKEN`. |

## `pinterest-engine` — Pinterest Engine

Tier-neutral Pinterest agent core: connection and API client, WooCommerce catalog feed (/wp-json/agency/v1/pinterest/snapshot), workspace and operation factory, the profile-parameterised plugin and the portable handoff archive. Profiles come from pinterest-agent (launch) or pinterest-agent-premium.

| | |
| --- | --- |
| Category | integration |
| Agent tier | engine |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, woocommerce |
| Requires plugins | woocommerce |
| Composer | — |
| Presets | — |

## `privacy` — Privacy & Retention

Gravatar opt-out, scheduled order personal-data anonymisation, form-submission retention, comment IP scrubbing and WordPress privacy exporter/eraser integration.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default), `gdpr` (GDPR) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Apply the privacy and retention policy. |
| `anonymize_orders_after_days` | integer | `0` | Irreversibly replace personal order fields on orders older than this. 0 disables. Order totals and line items are retained for accounting. Range: 0..—. |
| `disable_gravatar` | boolean | `false` | Return no avatar URL and no avatar markup, preventing requests to gravatar.com. |
| `retention_days` | integer | `365` | Delete agency_submission posts older than this and scrub comment IP/user-agent data older than this. Range: 1..—. |
| `policy_page_slug` | string | `"privacy-policy"` | Published page used by get_privacy_policy_url(). Empty leaves WordPress's own setting in place. |
| `anonymize_comments` | boolean | `false` | Do not store comment IP addresses or user agents, and scrub old values daily after retention_days. |
| `export_requests` | boolean | `true` | Register form-submission data exporters and erasers with WordPress's privacy tools. |

### Presets

- **default** — Default — inherits all defaults.
- **gdpr** — GDPR: Aggressive retention: anonymise orders after a year, remove Gravatars, scrub comments and keep export tools on. Overrides: `anonymize_orders_after_days=365`, `disable_gravatar=true`, `retention_days=180`, `anonymize_comments=true`, `export_requests=true`

## `redirects` — Redirects and 404 Log

Config-driven exact, slash and opt-in regex redirects, optional 404 forwarding, a capped 404 log and a Tools screen for promoting missed paths into redirects.

| | |
| --- | --- |
| Category | operations |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `rules` | array | `[]` | Array of {from, to, status} objects. from is a site-relative path; prefix it with regex: to use a PCRE pattern. status is 301, 302, 307 or 308. |
| `log_404` | boolean | `true` | Record recent front-end 404 paths in a capped option for review under Tools. |
| `redirect_404_to` | string | `""` | Optional site-relative path or absolute URL that receives a 302 after a 404 is logged. Leave empty to keep the 404 response. |
| `preserve_query` | boolean | `true` | Append the original query string to redirect destinations that do not already include one. |
| `case_sensitive` | boolean | `false` | Match paths case-sensitively. Leave false to treat /About and /about as the same path. |
| `max_log_rows` | integer | `500` | Maximum number of recent 404 records kept in the option. Oldest rows are discarded first. Range: 10..5000. |

### Presets

- **default** — Default: Log 404s, preserve query strings and match paths case-insensitively. — inherits all defaults.

## `search` — Search

Weighted title, excerpt and content relevance for front-end search, post-type and exclusion limits, short-query handling and optional admin search improvements.

| | |
| --- | --- |
| Category | content |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `post_types` | array | `["post","page","product"]` | Post types included in front-end search. Missing types (for example product without WooCommerce) are ignored. |
| `exclude_ids` | array | `[]` | Post or page IDs removed from search results, useful for legal, thank-you or internal pages. |
| `min_length` | integer | `2` | Queries shorter than this many characters return no results. Set 0 to allow any query. Range: 0..—. |
| `weight_title` | integer | `10` | Relative relevance score for a title match. Range: 0..—. |
| `weight_content` | integer | `1` | Relative relevance score for a content match. Range: 0..—. |
| `weight_excerpt` | integer | `2` | Relative relevance score for an excerpt match. Range: 0..—. |
| `admin_search` | boolean | `false` | Apply the same weighted relevance to the main search in wp-admin. |
| `order_by_relevance` | boolean | `true` | Order results by weighted relevance before date. Explicit orderby/order query arguments are respected. |
| `search_everything` | boolean | `false` | Ignore the post_types list and search every post type that is publicly searchable. Admin search is never post-type limited. |

### Presets

- **default** — Default: Search posts, pages and products, with title matches ranked above excerpts and content. — inherits all defaults.

## `security` — Security Hardening

Hardens WordPress defaults: XML-RPC, version disclosure, user enumeration, login brute force, security headers and optional HTTPS enforcement.

| | |
| --- | --- |
| Category | security |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `balanced` (Balanced), `strict` (Strict) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the security hardening block on or off without removing it from the composition. |
| `disable_xmlrpc` | boolean | `true` | Disable the XML-RPC endpoint and remove all XML-RPC methods, including pingbacks. |
| `remove_version` | boolean | `true` | Remove the generator and WordPress core asset version. Preserve theme/plugin version keys so edited CSS and JavaScript invalidate browser caches. |
| `disable_file_editor` | boolean | `true` | Define DISALLOW_FILE_EDIT so administrators cannot edit theme and plugin PHP from wp-admin. |
| `disable_user_enumeration` | boolean | `true` | Block REST user listings for guests, remove the users sitemap and stop author-ID scanning. |
| `security_headers` | boolean | `true` | Send X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options and optional HSTS headers. |
| `force_https` | boolean | `false` | Redirect front-end and admin HTTP requests to HTTPS. Enable only when TLS termination is configured correctly. |
| `login_limit` | boolean | `true` | Throttle repeated failed logins by client IP and username using a short-lived transient. |
| `login_limit_attempts` | integer | `5` | Failed attempts allowed per IP and username inside the window before authentication is refused. Range: 1..100. |
| `login_limit_window` | integer | `900` | Seconds the failed-attempt counter survives. The lockout expires automatically; it never becomes permanent. Range: 60..—. |
| `disable_pingbacks` | boolean | `true` | Close pingbacks/trackbacks and remove the X-Pingback header and XML-RPC pingback methods. |
| `restrict_rest_users` | boolean | `false` | Remove /wp/v2/users endpoints for unauthenticated requests. Requires disable_user_enumeration for sitemap and author-scan blocking. |
| `block_author_scan` | boolean | `true` | Return a 404 for numeric ?author=N requests used to enumerate usernames. |
| `hsts_max_age` | integer | `31536000` | Seconds browsers should remember HTTPS. Set to 0 to disable HSTS. Sent only over HTTPS or when force_https is enabled. Range: 0..—. |
| `headers` | object | `{}` | Additional response headers as name/value pairs. Names are validated and unsafe values are ignored. |

### Presets

- **balanced** — Balanced: Safe defaults for a typical marketing or content site. — inherits all defaults.
- **strict** — Strict: Stricter throttling, guest REST user lockdown, long HSTS and HTTPS enforcement. Overrides: `force_https=true`, `login_limit_attempts=3`, `login_limit_window=1800`, `restrict_rest_users=true`, `hsts_max_age=63072000`, `headers={"Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Resource-Policy":"same-origin"}`

## `seo` — SEO Essentials

Search metadata, canonical URLs, robots directives, Open Graph, Twitter cards, JSON-LD and robots.txt additions with automatic deferral to an active SEO plugin.

| | |
| --- | --- |
| Category | marketing |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | — |
| Composer | — |
| Presets | `default` (Default) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn this block's behaviour on or off without removing it from the composition. |
| `defer_to_plugin` | boolean | `true` | When Yoast SEO, Rank Math, All in One SEO or SEOPress is active, output no SEO tags so the plugin remains the single source of truth. |
| `title_separator` | string | `"—"` | Separator used between the page title and site name in the document title. Leave empty to keep the current separator. |
| `default_description` | string | `""` | Fallback meta description for archives, the front page and any content without an excerpt. |
| `default_og_image` | string | `""` | Absolute URL of the image used when a page has no featured image. |
| `twitter_handle` | string | `""` | Site handle including or excluding the leading @ (for example @northwind). |
| `organization_name` | string | `""` | Name used in Organization and Article JSON-LD. Falls back to the site title when empty. |
| `organization_logo` | string | `""` | Absolute URL of the logo used in Organization JSON-LD. |
| `enable_jsonld` | boolean | `true` | Output Organization, WebSite, BreadcrumbList and Article structured data where appropriate. |
| `enable_sitemap` | boolean | `true` | Keep WordPress core's XML sitemap enabled. Set false to disable it without adding a replacement. |
| `noindex_search` | boolean | `true` | Add a noindex directive to internal search result pages. |
| `noindex_author` | boolean | `true` | Add a noindex directive to author archive pages. |
| `canonical` | boolean | `true` | Replace core's rel=canonical output with canonical URLs for singular content, archives and paginated pages. |
| `robots_txt_extra` | string | `""` | Extra lines appended to the virtual robots.txt. Plain text only; HTML is stripped. |

### Presets

- **default** — Default: Metadata and JSON-LD enabled, automatically deferred when a major SEO plugin is active. — inherits all defaults.

## `whatsapp-agent-premium` — WhatsApp Agent Premium

Secure connection to the managed Python Premium agent for recurring reports, reviewed outreach and customer assistance.

| | |
| --- | --- |
| Category | integration |
| Agent tier | premium |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, marketing-data, whatsapp-engine |
| Conflicts | whatsapp-automation |
| Requires plugins | — |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `api_url` | string | `""` | Premium API HTTPS base URL. Configure on the server for this client installation. Env: `AGENCY_WHATSAPP_AGENT_PREMIUM_API_URL`. |
| `tenant_id` | string | `""` | Premium client ID. Configure on the server for this client installation. Env: `AGENCY_WHATSAPP_AGENT_PREMIUM_TENANT_ID`. |
| `viewer_token` | string | `""` | Premium read-only token. Configure on the server for this client installation. **Sensitive — use an environment variable.** Env: `AGENCY_WHATSAPP_AGENT_PREMIUM_VIEWER_TOKEN`. |
| `operator_token` | string | `""` | Premium operator token. Configure on the server for this client installation. **Sensitive — use an environment variable.** Env: `AGENCY_WHATSAPP_AGENT_PREMIUM_OPERATOR_TOKEN`. |
| `feed_token` | string | `""` | Independent store data feed token. Configure on the server for this client installation. **Sensitive — use an environment variable.** Env: `AGENCY_WHATSAPP_AGENT_PREMIUM_FEED_TOKEN`. |

## `whatsapp-automation` — WhatsApp Support Automation

One-time WhatsApp chatbot: the visual flow builder, deterministic chatbot workflow engine, order-status lookup and runtime bundle import/export on top of whatsapp-engine.

| | |
| --- | --- |
| Category | integration |
| Agent tier | one-time |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, marketing-data, whatsapp-engine |
| Conflicts | whatsapp-agent-premium |
| Requires plugins | — |
| Composer | — |
| Presets | — |

## `whatsapp-engine` — WhatsApp Engine

Tier-neutral WhatsApp Cloud API engine: client-owned Meta connection and admin screen, verified webhook, STOP/START opt-out, conversation records, inbox and human replies, approved-template campaigns, queue worker and retention/erasure.

| | |
| --- | --- |
| Category | integration |
| Agent tier | engine |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core, marketing-data |
| Requires plugins | — |
| Composer | — |
| Presets | — |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `worker_batch_size` | integer | `20` | Maximum queued WhatsApp replies considered per scheduler invocation. A value saved under whatsapp-automation before the engine split still applies until one is saved here. Range: 1..50. |

## `woocommerce` — WooCommerce Storefront

Store integration block: HPOS compatibility, lean checkout fields, cart-fragment control, currency/country defaults, COD and shipping-threshold policy.

| | |
| --- | --- |
| Category | commerce |
| Type | mu-plugin |
| Version | 1.0.0 |
| Requires | core |
| Requires plugins | woocommerce |
| Composer | wpackagist-plugin/woocommerce:^11.2 |
| Presets | `default` (Default), `storefront` (Storefront) |

### Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turn the store integration on or off without removing the block from the composition. |
| `declare_hpos_compatibility` | boolean | `true` | Tell WooCommerce that this site's code is compatible with High-Performance Order Storage (custom order tables). |
| `disable_cart_fragments` | boolean | `true` | Dequeue wc-cart-fragments outside the cart and checkout to remove the AJAX cart-refresh payload from every page. |
| `checkout_company_field` | string | `"optional"` | Show the billing/shipping company field as hidden, optional or required. One of: `hidden`, `optional`, `required`. |
| `checkout_phone_field` | string | `"optional"` | Show the billing phone field as hidden, optional or required. One of: `hidden`, `optional`, `required`. |
| `currency` | string | `""` | ISO 4217 currency code such as GBP. Leave empty to keep the WooCommerce store setting. |
| `country` | string | `""` | Country code, optionally with a state, for example GB or GB:ENG. Leave empty to keep WooCommerce defaults. |
| `free_shipping_threshold` | number | `0` | Zero every shipping rate once the cart subtotal reaches this amount, in store currency. Set 0 to disable. This changes shipping totals deliberately; it is not a silent coupon. Range: 0..—. |
| `enable_cod` | boolean | `false` | Force the WooCommerce Cash on Delivery gateway to be enabled through its settings filter. |
| `cod_title` | string | `"Cash on delivery"` | Checkout label used when the COD gateway is enabled by this block. |
| `disable_woocommerce_analytics` | boolean | `false` | Remove the wc-admin analytics feature flag and its Analytics submenu. Orders and reports remain available. |

### Presets

- **default** — Default — inherits all defaults.
- **storefront** — Storefront: HPOS-aware, lean front end with wc-admin analytics disabled. Overrides: `declare_hpos_compatibility=true`, `disable_cart_fragments=true`, `checkout_company_field="optional"`, `checkout_phone_field="optional"`, `disable_woocommerce_analytics=true`

