# Analytics block

Injects exactly one analytics provider and exposes a small event helper. The
block never stores credentials or secrets, and it does not enqueue a build
artifact: the snippets are inline.

## What it owns

- `wp_head` provider bootstrap and script tag.
- `wp_body_open`/`wp_footer` GTM noscript fallback.
- `wp_footer` custom body snippet.
- `window.agencyTrack(name, params)` on the front end.
- Consent deferral through the consent block's `window.agencyConsent` API and
  the `agency:consent` event.
- GA4 ecommerce events for WooCommerce (see below): `src/ecommerce-events.php`,
  `src/ecommerce-tracking.php` and `assets/ecommerce-events.js`.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `provider` | enum | `none` | `none`, `ga4`, `gtm`, `plausible` or `custom`. |
| `measurement_id` | string | `""` | GA4 measurement ID (`G-…`). Validated with a strict pattern. |
| `container_id` | string | `""` | GTM container ID (`GTM-…`). Validated with a strict pattern. |
| `domain` | string | `""` | Plausible reporting domain (`northwind.example`). |
| `script_url` | string | `""` | Optional script URL for Plausible or custom. Must be `http(s)`. |
| `anonymize_ip` | boolean | `true` | Adds `anonymize_ip: true` to the GA4 config object. |
| `respect_consent` | boolean | `true` | Gate provider scripts/helper on the consent block's analytics category. |
| `track_logged_in` | boolean | `false` | Inject for signed-in users. Default keeps staff activity out of reports. |
| `ecommerce_events` | boolean | `true` | Send GA4 ecommerce events on WooCommerce pages. No effect without WooCommerce. |
| `custom_head` | string | `""` | Trusted operator markup in `wp_head` for the custom provider. |
| `custom_body` | string | `""` | Trusted operator markup in `wp_footer` for the custom provider. |

## Presets

| Preset | Behaviour |
| --- | --- |
| `ga4` | `provider: ga4`, consent respected. Set `measurement_id`. |
| `gtm` | `provider: gtm`, consent respected. Set `container_id`. |
| `plausible` | `provider: plausible`, consent respected. Set `domain`. |
| `none` | `provider: none`; no output. |

## Consent gating

When `respect_consent` is true **and** the `consent` block is enabled in the
composition, provider script tags are emitted as:

```html
<script type="text/plain" data-agency-consent="analytics" async src="…"></script>
```

The consent block promotes the tag to `text/javascript` after the visitor
allows the `analytics` category. If the consent block is absent, the block falls
back to normal script tags instead of breaking the page.

`window.agencyTrack(name, params)` is always defined while a provider is active.
Until consent it returns `false` and does nothing (events are not queued, which
is the privacy-safe choice). After consent:

- `ga4` → `gtag('event', name, params)`
- `gtm` → `dataLayer.push({event: name, ...params})`
- `plausible` → `plausible(name, {props: params})`
- `custom` → a `window` `agency:track` CustomEvent with
  `detail = {event, params}` for your own listener.

`window.agencyTrack.provider` holds the provider name and
`window.agencyTrack.allowed()` says whether consent is given. The ecommerce
script uses them; other code can too.

## WooCommerce ecommerce events

When WooCommerce is active, a provider is set and `ecommerce_events` is on, the
block sends the GA4 ecommerce events that the Shopify storefront sends.

| Event | When |
| --- | --- |
| `view_item` | A single product page. |
| `view_item_list` | Shop, product category, tag and attribute pages, and product search. Up to 20 products from the main query, with `item_list_id`, `item_list_name` and `index`. |
| `add_to_cart` | An AJAX add from a classic Woo button, the WooCommerce Blocks product button or the commerce module's product form. A classic product form that reloads the page is reported on the next page load. |
| `view_cart` | The cart page, when the cart has items. |
| `begin_checkout` | The checkout page, when the cart has items. Not on order-received or order-pay. |

How it works:

- PHP builds the payload from `WC_Product` and the cart. Each item has
  `item_id` (SKU, or the product ID when there is no SKU), `item_name`, `price`
  (a number), `quantity`, `item_category` (first product category) and
  `item_variant` (variation attributes). Events carry `currency` from
  `get_woocommerce_currency()` and `value`.
- The payload is printed in the footer as
  `<script type="application/json" id="agency-ecommerce-events">`. It is encoded
  with `JSON_HEX_TAG` and related flags, so product text cannot break out.
- `assets/ecommerce-events.js` reads it and calls `window.agencyTrack()`. So
  the same consent gate applies. If consent comes later on the same page, that
  page's events are sent once after the `agency:consent` event. Nothing is
  stored.
- For `add_to_cart` the script remembers which add button or form was used.
  The first success event (`added_to_cart` from jQuery,
  `wc-blocks_added_to_cart` or `agency:cart-updated`) reports it. A repeat of
  the same add within 1.5 seconds is ignored. Products on the page are in the
  payload, so the event has full details. Other products send `item_id` only.
- A classic product form posts and reloads. The `woocommerce_add_to_cart` hook
  saves the line in the WooCommerce session. The next rendered page sends it
  once and clears it. AJAX and REST adds skip this, so nothing is sent twice.
- GA4 gets the parameters as-is. GTM gets `{ecommerce: null}` and then
  `{event, ecommerce: {...}}`, the standard GTM ecommerce shape. Plausible gets
  flat props (`currency`, `value`, first `item_id` and `item_name`, item count).
- If a full-page cache serves the HTML, the one-shot `add_to_cart` from the
  session only appears on uncached pages. WooCommerce cart pages are normally
  not cached.

Tests: `php modules/analytics/tests/ecommerce-events-tests.php` (plain PHP, no
WordPress).

## Operational notes

- Measurement and container IDs are normalised to upper case and rejected if
  they do not match the provider pattern; an invalid ID logs a debug message
  via `agency_log()` and emits nothing.
- `script_url` must include an `http` or `https` scheme. Relative URLs are
  rejected so a misconfiguration cannot load from an unexpected origin.
- `custom_head` and `custom_body` are trusted markup and are intentionally not
  HTML-escaped (escaping would break scripts). Never put API secrets in
  `agency.config.json`. They are **not** automatically consent-gated because
  arbitrary markup cannot be safely deferred; if you need gating, place scripts
  in those snippets with
  `type="text/plain" data-agency-consent="analytics"`.
- The GTM `<noscript>` iframe is only printed when the request is not consent
  gated; with JavaScript disabled there is no way to record consent.
- No cookies are set by this block. It does not store secrets.
- GA4's `anonymize_ip` flag is retained for compatibility; GA4 anonymizes IPs by
  default. Plausible ignores it.
