---
title: "WooCommerce and HPOS"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Use supported commerce data stores and verify storage compatibility through real order flows."
sources: ["woo-hpos", "woo-crud"]
repo_paths: ["modules/woocommerce/woocommerce.php", "modules/woocommerce/README.md", "modules/privacy/privacy.php", "config/clients/example-store.json"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# WooCommerce and HPOS

WooCommerce owns product/order/customer/stock semantics. Use its CRUD objects and supported query APIs so the implementation works across data stores. Do not write orders through raw `wp_posts`/`postmeta`, infer order IDs from a post query, or use low-level SQL as a performance shortcut around business validation.

## Local policy module

`woocommerce` declares a WooCommerce dependency and filters store policy. It is not selected in the marketing baseline. Its HPOS flag declares compatibility through Woo's feature utility; that declaration does not migrate data or turn HPOS on. Confirm actual plugin version, storage mode, installed extensions, and code paths in staging.

Classic `woocommerce_checkout_fields` filters do not automatically update Checkout Block fields. Cart fragments can be dequeued outside cart/checkout, which requires a deliberate mini-cart refresh strategy. The free-shipping threshold zeroes rates according to the implemented subtotal logic; it is a business rule to test against coupons/taxes/packages, not a generic performance setting.

## Verification

Test variable products, stock, coupons, tax display, shipping zones/rates, chosen checkout type, payment test mode, order creation/status/refund, mail, CRM events, and privacy anonymization with the active order store. Keep gateway credentials and privileged `/wc/v3` secrets server-side.

A module loading without error or declaring HPOS compatibility is weaker evidence than an order completing successfully. Record actual cart/checkout/order outcomes and any extension compatibility checks before release.

## Official sources

- [woo-hpos](https://developer.woocommerce.com/docs/features/high-performance-order-storage/) · [[90-Sources/woo-hpos]]
- [woo-crud](https://developer.woocommerce.com/docs/best-practices/data-management/crud-objects/) · [[90-Sources/woo-crud]]

## Repository evidence

- [modules/woocommerce/woocommerce.php](<../../modules/woocommerce/woocommerce.php>)
- [modules/woocommerce/README.md](<../../modules/woocommerce/README.md>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
- [config/clients/example-store.json](<../../config/clients/example-store.json>)
