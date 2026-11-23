# WooCommerce Storefront block

Owns store-level policy that can be expressed as WordPress/WooCommerce filters.
It does **not** create products, migrate orders, or write options at load time.
WooCommerce must be installed and active; the block shows an admin notice while
it is missing and otherwise leaves the store untouched.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `declare_hpos_compatibility` | boolean | `true` | Declare `custom_order_tables` compatibility on `before_woocommerce_init` |
| `disable_cart_fragments` | boolean | `true` | Dequeue `wc-cart-fragments` outside cart/checkout |
| `checkout_company_field` | enum `hidden`, `optional`, `required` | `optional` | Billing and shipping company field in classic and Block Checkout |
| `checkout_phone_field` | enum `hidden`, `optional`, `required` | `optional` | Billing phone field in classic and Block Checkout |
| `currency` | string | `""` | ISO 4217 override; empty keeps the store setting |
| `country` | string | `""` | Default checkout country, optionally `GB:ENG` |
| `free_shipping_threshold` | number | `0` | Zero shipping rates at or above this displayed subtotal; `0` disables |
| `enable_cod` | boolean | `false` | Enable the COD gateway through its settings filter |
| `cod_title` | string | `Cash on delivery` | COD label when enabled by this block |
| `disable_woocommerce_analytics` | boolean | `false` | Remove wc-admin analytics features and menu |

Presets: `default`, `storefront` (HPOS-aware, no cart fragments, analytics
disabled).

## HPOS (High-Performance Order Storage)

`declare_hpos_compatibility` calls:

```php
FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
```

This declares the block compatible with WooCommerce custom order tables. It is
not a migration and does not flip the store's storage mode. Enable HPOS in
**WooCommerce → Settings → Advanced → Features** and test order flows before
claiming compatibility in production. Declaring a feature without testing it can
hide a real incompatibility warning, so keep this `false` if other custom code
still uses `wp_posts`/`wp_postmeta` for orders.

The block itself only uses WooCommerce CRUD objects (`WC_Order` methods) when it
touches orders — see the `privacy` block for anonymisation.

## Checkout behaviour

- `hidden` removes the field from checkout; `optional` sets `required => false`;
  `required` sets `required => true`.
- Company applies to both billing and shipping. Phone is billing-only in
  WooCommerce's default checkout.
- These are field definitions, not validation. A required company field still
  relies on WooCommerce's normal checkout validation.
- `woocommerce_checkout_fields` targets the classic checkout. The Cart/Checkout
  blocks use WooCommerce's separate field API, so test the block checkout after
  changing these values; a theme or plugin may need to mirror the setting.
- If a theme or another plugin re-adds the field after this filter, the last
  filter wins. Use the `woocommerce_checkout_fields` priority if you need to
  resolve a conflict.

## Cart fragments

Cart fragments keep mini-cart counts fresh via AJAX on every page. When
`disable_cart_fragments` is on, the block dequeues `wc-cart-fragments` on all
front-end requests except `is_cart()` and `is_checkout()`. Themes that render a
mini-cart in the header must update it through their own mechanism or accept a
stale count.

## Currency and country

- `currency` must be a three-letter ISO code. Invalid values are ignored and the
  store setting is kept.
- `country` accepts `GB` or `GB:ENG`. Country filters use
  `default_checkout_billing_country` / `default_checkout_shipping_country`;
  the optional state uses the matching `*_state` filters.
- These are defaults, not restrictions. Customers can still change country
  unless WooCommerce shipping zones restrict them.

## Free shipping threshold

When the displayed cart subtotal (before coupons, including tax when prices are
displayed inclusive) is at or above the threshold, every shipping rate in the
package has its cost set to `0` and taxes cleared. This **does change shipping
totals**. It is documented as a business rule, not a hidden discount. Product
prices, coupons and taxes are never modified.

Use the `agency_woocommerce_free_shipping_threshold` filter to vary the threshold
per customer role or package. The block fires
`agency_woocommerce_free_shipping_applied` after zeroing rates.

If you need a true WooCommerce free-shipping method with zone rules, configure
that method instead and leave this setting at `0`.

## Cash on delivery

`enable_cod` filters `option_woocommerce_cod_settings` and sets `enabled` to
`yes`, optionally replacing `title`. It is read-only and does not save the
option. WooCommerce's built-in COD gateway must still be present (it ships with
WooCommerce). Disabling this setting leaves the store's own gateway settings
untouched.

## Analytics

`disable_woocommerce_analytics` removes `analytics` from
`woocommerce_admin_features` and removes the Analytics submenu. Orders, reports
and other wc-admin screens are unaffected. Use it when analytics is owned by the
agency's analytics block or a consent-gated provider.

## Hooks

| Hook | Type | Notes |
| --- | --- | --- |
| `before_woocommerce_init` | action | HPOS declaration |
| `woocommerce_checkout_fields` | filter | Company/phone modes |
| `woocommerce_currency` | filter | Currency override |
| `default_checkout_billing_country`, `default_checkout_shipping_country` | filter | Country default |
| `default_checkout_billing_state`, `default_checkout_shipping_state` | filter | State default |
| `woocommerce_package_rates` | filter (priority 100) | Threshold zeroing |
| `option_woocommerce_cod_settings` | filter | COD enable/title |
| `woocommerce_admin_features` | filter | Analytics feature removal |
| `agency_woocommerce_free_shipping_threshold` | filter | Per-request threshold |
| `agency_woocommerce_free_shipping_applied` | action | After rates are zeroed |

## Operational notes

- Keep WooCommerce updated; the composer constraint is
  `wpackagist-plugin/woocommerce:^11.2`.
- Test HPOS and checkout-block checkout after changing any checkout setting.
- The block performs no writes at load time. It is safe to load on every request.
- If WooCommerce is deactivated, all Woo hooks are inert and an admin notice is
  shown to users who can activate plugins.

## Checkout Blocks policy

Company/phone modes are exposed through Woo's native
`woocommerce_checkout_company_field` and `woocommerce_checkout_phone_field`
option filters as well as classic checkout fields. Store API address validation
therefore receives the same policy. Commerce's `checkout_phone_required=true`
takes precedence over an optional/hidden phone mode. Stored merchant options
are not rewritten on each request. Additional client fields belong in
`woocommerce_register_additional_checkout_field()` on `woocommerce_init`;
commerce provides an opt-in consent example. Verify gateway-specific forms on
both checkout surfaces when selecting extensions.

## Native merchant settings authority

Company/phone policy is read from WooCommerce's saved options. Currency, base country and COD settings also remain merchant-owned; request-time filters no longer override saved checkout or gateway controls with composition defaults. Configure these in WooCommerce Settings. The custom free-shipping-threshold rule can be changed under Settings → Client settings → WooCommerce; it is not a replacement for native zone-based free shipping.
