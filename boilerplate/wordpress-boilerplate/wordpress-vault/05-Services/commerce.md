---
title: "Commerce Services service"
type: "reference"
updated: "2026-11-11"
status: "repository-observation"
summary: "Reusable WooCommerce domain layer: catalogue queries and filters, money formatting, cart and coupon mutation, wishlist, customer auth, checkout state, orders and address book, with REST routes and section adapters."
sources: ["woo-hpos"]
repo_paths: ["modules/commerce/module.json", "modules/commerce/README.md", "modules/commerce/commerce.php", "modules/commerce/lib", "modules/commerce/utils"]
tags: ["wordpress", "05-services", "commerce", "woocommerce", "cart", "checkout"]
api_versions: []
---

# Commerce Services service

## Responsibility and activation

`commerce` is the reusable business layer for a WooCommerce storefront. It owns
catalogue reads, money formatting, cart and coupon mutations, wishlist
persistence, customer authentication, checkout state, order reads and the
address book. It does not render raw markup: `lib/Templates.php` maps normalised
domain data onto the [[05-Services/components]] section components, and
`utils/helpers.php` exposes a guarded PHP API for themes, patterns and shortcodes.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**.
Runtime manifest default `enabled`: `true`. The example store composition
enables it with the `storefront` preset.

Hard module dependencies: `core`, `woocommerce`. WordPress plugin dependency:
`woocommerce`. Recommends: `components`, `email`, `crm-webhooks`. The
composition CLI automatically adds `woocommerce` when `commerce` is included.

## Services map

| File | Responsibility |
|---|---|
| `lib/Settings.php` | Typed settings, URL resolution, brand and placeholder interpolation |
| `lib/Money.php` | Currency symbol/separators, tax display, discounts, parsing |
| `lib/ProductRepository.php` | Published product queries, normalised DTO, filters, categories |
| `lib/Filters.php` | Query-string parsing, active chips, sort and removable URLs |
| `lib/Cart.php` | WC_Cart add/update/remove/clear, coupons, totals, free-shipping progress |
| `lib/Coupons.php` | WC_Coupon validation and cart delegation |
| `lib/Wishlist.php` | User-meta, Woo session or guest-cookie persistence |
| `lib/Auth.php` | `wp_signon`, Woo customer registration, reset, rate limits, user DTO |
| `lib/Orders.php` | `wc_get_orders`, order DTO, downloads, `WC_Customer` address writes |
| `lib/Checkout.php` | Checkout field map, country/state options, gateways, terms, validation |
| `lib/Templates.php` | Domain DTO to component argument adapters |
| `lib/Rest.php` | `agency/v1` routes and permission callbacks |
| `lib/Permission.php` | REST nonce, account/capability and rate-limit boundaries |

## Settings groups

The manifest exposes 48 typed settings. Inspect `bun run agency show commerce`
for the current contract. The important groups are:

- **Catalogue**: currency, decimals/separators, tax display, page size, low-stock
  threshold, image ratio, review toggle and enabled filter groups.
- **Cart**: page slugs, add-to-cart redirect, mini-cart mode, free-shipping
  threshold, coupon toggle, delivery/returns/dispatch copy.
- **Wishlist**: enable, storage mode, maximum items and guest lifetime.
- **Auth**: registration, terms, minimum password, login/logout redirects and
  rate-limit window.
- **Checkout**: guest checkout, terms page, phone requirement and newsletter
  consent field.
- **Operations**: asset loading, shortcodes, REST toggle, footer menus and
  announcement content.

Every setting is read through `agency_setting('commerce', ...)`; the
`agency_commerce_setting` filter can override one value per request.

## Presets

| Preset | Intent |
|---|---|
| `default` | Standard store, guest checkout, drawer cart |
| `storefront` | Balanced DTC defaults with wishlist and reviews |
| `marketplace` | Denser catalogue, square media, larger page size |
| `membership` | Accounts-first, no guest checkout, persistent wishlist |
| `minimal` | Catalogue-first, page mini cart, no wishlist or reviews |

## PHP and REST surface

The public API is documented in
[modules/commerce/README.md](<../../modules/commerce/README.md>). The main entry
points are `agency_commerce_products()`, `agency_commerce_cart()`,
`agency_commerce_add_to_cart()`, `agency_commerce_wishlist_toggle()`,
`agency_commerce_login()`, `agency_commerce_checkout()` and
`agency_commerce_render()`.

REST routes live under `agency/v1`: catalogue reads are public and non-mutating;
cart, wishlist, auth, account, address and checkout routes require the standard
REST nonce and the appropriate account or capability check. `/auth/nonce`
returns a fresh nonce for the current cookie so an SPA can continue after login
without a full reload.

## Security boundaries

- Mutating routes are never `__return_true`; each has a real permission callback.
- Auth attempts are rate-limited in the service, not double-counted in the
  permission layer.
- Login returns a generic failure message.
- Order reads enforce customer ownership unless the caller has
  `manage_woocommerce`.
- Address writes use `WC_Customer::save()`, not raw postmeta.
- Wishlist guest tokens are random HTTP-only cookies mapped to transients.
- Checkout validation is a helper; WooCommerce remains the authoritative order
  handler and order creator.

## Cross-service consequences

Relies on WooCommerce CRUD/HPOS contracts ([[06-Integrations/WooCommerce and HPOS]]).
Presentation comes from [[05-Services/components]]; themes can restyle it without
touching the domain layer. Email and CRM integrations can subscribe to the
documented actions or the existing WooCommerce hooks. Disabling `components`
does not break the domain services, but `agency_commerce_render()` returns an
empty string until a presentation package is available.

## Verification specific to this service

On 2026-11-09 the repository ran `bun run agency lint --all`,
`bun run blocks:validate`, the nine CLI tests (29 assertions), strict component
checks (59 components) and PHP 8.3 syntax checks for every commerce file. After
`bun run agency sync --config config/clients/example-store.json`, WooCommerce
11.2.2 was installed in the local stack and the following were exercised through
WP-CLI and HTTP:

- product DTO, product card, product detail, grid, filters, toolbar, reviews,
  category navigation, footer and announcement rendered non-empty;
- a simple product (id 23) and a variable product (id 24) were created through
  Woo CRUD; the variable detail rendered both attribute options;
- REST catalogue and filter endpoints returned normalised payloads;
- cookie-backed REST cart add/get returned the line and totals; checkout state
  returned four field groups and the COD gateway after enabling it;
- wishlist toggle persisted for a guest; checkout rendered the WooCommerce
  checkout nonce and ship-to-different-address field;
- login, account, registration, logout and nonce-refresh worked with a cookie
  jar, including a valid post-login REST nonce.

Not claimed: a real payment, order placement, refund, HPOS migration, tax
calculation against a production ruleset, email delivery or a browser
accessibility pass for the new sections. Those remain required before production
sign-off.

## Official sources

- [woo-hpos](https://developer.woocommerce.com/docs/features/high-performance-order-storage/) · [[90-Sources/woo-hpos]]

## Repository evidence

- [modules/commerce/module.json](<../../modules/commerce/module.json>)
- [modules/commerce/README.md](<../../modules/commerce/README.md>)
- [modules/commerce/commerce.php](<../../modules/commerce/commerce.php>)
- [modules/commerce/lib](<../../modules/commerce/lib>)
- [modules/commerce/utils](<../../modules/commerce/utils>)


Current commerce integration and verification: [[01-Repository/Storefront Parity]]. Read the owning module README and [ecommerce coverage](../../docs/architecture/ecommerce-features.md) for the native section, class, checkout and client-reuse contracts.
