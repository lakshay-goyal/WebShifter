---
title: "WooCommerce Storefront service"
type: "reference"
updated: "2026-11-11"
status: "repository-observation"
summary: "Store integration block: HPOS compatibility, lean checkout fields, cart-fragment control, currency/country defaults, COD and shipping-threshold policy."
sources: ["woo-hpos"]
repo_paths: ["modules/woocommerce/module.json", "modules/woocommerce/README.md", "modules/woocommerce/woocommerce.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# WooCommerce Storefront service

## Responsibility and activation

Store integration block: HPOS compatibility, lean checkout fields, cart-fragment control, currency/country defaults, COD and shipping-threshold policy.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: `woocommerce`. Composer declarations: `wpackagist-plugin/woocommerce:^11.2`.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show woocommerce` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the store integration on or off without removing the block from the composition. |
| `declare_hpos_compatibility` | boolean | `true` |  | Tell WooCommerce that this site's code is compatible with High-Performance Order Storage (custom order tables). |
| `disable_cart_fragments` | boolean | `true` |  | Dequeue wc-cart-fragments outside the cart and checkout to remove the AJAX cart-refresh payload from every page. |
| `checkout_company_field` | string | `"optional"` | enum=["hidden", "optional", "required"] | Show the billing/shipping company field as hidden, optional or required. |
| `checkout_phone_field` | string | `"optional"` | enum=["hidden", "optional", "required"] | Show the billing phone field as hidden, optional or required. |
| `currency` | string | `""` |  | ISO 4217 currency code such as GBP. Leave empty to keep the WooCommerce store setting. |
| `country` | string | `""` |  | Country code, optionally with a state, for example GB or GB:ENG. Leave empty to keep WooCommerce defaults. |
| `free_shipping_threshold` | number | `0` | minimum=0 | Zero every shipping rate once the cart subtotal reaches this amount, in store currency. Set 0 to disable. This changes shipping totals deliberately; it is not a silent coupon. |
| `enable_cod` | boolean | `false` |  | Force the WooCommerce Cash on Delivery gateway to be enabled through its settings filter. |
| `cod_title` | string | `"Cash on delivery"` |  | Checkout label used when the COD gateway is enabled by this block. |
| `disable_woocommerce_analytics` | boolean | `false` |  | Remove the wc-admin analytics feature flag and its Analytics submenu. Orders and reports remain available. |

## Presets

- `default`: Default; overrides `{}`.
- `storefront`: Storefront; overrides `{"declare_hpos_compatibility": true, "disable_cart_fragments": true, "checkout_company_field": "optional", "checkout_phone_field": "optional", "disable_woocommerce_analytics": true}`.

## Cross-service consequences

Coordinate real Woo activation/storage mode, classic versus Checkout Block fields, cart fragments, shipping policy, mail, privacy and CRM. See [[06-Integrations/WooCommerce and HPOS]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Complete variable-product/coupon/shipping/test-payment/order/refund flows with HPOS and the actual checkout surface. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Owns store-level policy that can be expressed as WordPress/WooCommerce filters.
It does **not** create products, migrate orders, or write options at load time.
WooCommerce must be installed and active; the block shows an admin notice while
it is missing and otherwise leaves the store untouched.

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `before_woocommerce_init` | 33 |
| `add_action` | `wp_enqueue_scripts` | 34 |
| `add_action` | `admin_notices` | 35 |
| `add_action` | `admin_menu` | 36 |
| `add_filter` | `woocommerce_checkout_fields` | 38 |
| `add_filter` | `woocommerce_currency` | 39 |
| `add_filter` | `woocommerce_package_rates` | 40 |
| `add_filter` | `option_woocommerce_cod_settings` | 41 |
| `add_filter` | `woocommerce_admin_features` | 42 |
| `add_filter` | `default_checkout_billing_country` | 44 |
| `add_filter` | `default_checkout_shipping_country` | 45 |
| `add_filter` | `default_checkout_billing_state` | 46 |
| `add_filter` | `default_checkout_shipping_state` | 47 |

## Official sources

- [woo-hpos](https://developer.woocommerce.com/docs/features/high-performance-order-storage/) · [[90-Sources/woo-hpos]]

## Repository evidence

- [modules/woocommerce/module.json](<../../modules/woocommerce/module.json>)
- [modules/woocommerce/README.md](<../../modules/woocommerce/README.md>)
- [modules/woocommerce/woocommerce.php](<../../modules/woocommerce/woocommerce.php>)


Current commerce integration and verification: [[01-Repository/Storefront Parity]]. Read the owning module README and [ecommerce coverage](../../docs/architecture/ecommerce-features.md) for the native section, class, checkout and client-reuse contracts.
