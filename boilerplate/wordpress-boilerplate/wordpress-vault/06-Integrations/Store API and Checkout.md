---
title: "Store API, cart sessions, and checkout fields"
type: "topic"
updated: "2026-11-11"
status: "guidance"
summary: "Keep public buyer APIs separate from privileged store administration and verify the chosen checkout surface."
sources: ["woo-store-api", "woo-checkout-fields", "woo-crud"]
repo_paths: ["modules/woocommerce/woocommerce.php", "modules/headless/README.md"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Store API, cart sessions, and checkout fields

The Store API serves customer-facing products/cart/checkout, while WooCommerce's administrative REST API serves privileged store operations. Public-facing does not mean every cart mutation is free of session/nonce/token requirements. Read the exact Store API endpoint contract before implementing a browser or native cart.

## This starter

Native WooCommerce checkout is the default commerce architecture. The policy module exposes company/phone modes through both classic field filters and Woo native checkout option filters. Optional order consent is registered on woocommerce_init through the supported additional-fields API. If the client requests required phone/company/custom fields, first identify which checkout actually renders, then use its supported extension API and server validation. A classic filter's unit test cannot establish block-checkout behavior.

## Buyer and cache boundaries

Maintain one cart/session identity per buyer. Keep cart, checkout, account, order, payment, and tokenized responses out of shared caches. Do not cache an authenticated server request globally or ship a `/wc/v3` consumer secret in a browser/Expo bundle. Scope public catalogue caching to appropriate price/locale/tax/stock variation and invalidation rules.

## Test actual purchase states

Guest and signed-in buyers, empty/cart restore, quantity changes, invalid coupon, out-of-stock item, address/rate changes, validation errors, payment decline/retry, and successful order. Check mini-cart behavior after fragments are disabled and after back/forward navigation. A local UI success state must reflect the server result, not a guessed order or optimistic payment completion.

Exact gateway, Store API token, and field APIs remain version-sensitive; re-open the relevant official reference before changing integration code.

## Official sources

- [woo-store-api](https://developer.woocommerce.com/docs/apis/store-api/) · [[90-Sources/woo-store-api]]
- [woo-checkout-fields](https://developer.woocommerce.com/docs/block-development/tutorials/how-to-additional-checkout-fields-guide/) · [[90-Sources/woo-checkout-fields]]
- [woo-crud](https://developer.woocommerce.com/docs/best-practices/data-management/crud-objects/) · [[90-Sources/woo-crud]]

## Repository evidence

- [modules/woocommerce/woocommerce.php](<../../modules/woocommerce/woocommerce.php>)
- [modules/headless/README.md](<../../modules/headless/README.md>)


Current native policy, order-key confirmation and purchase-flow evidence:
[[01-Repository/Storefront Parity]]. The reused confirmation template retains
Woo's access checks. No /wc/v3 secrets enter browser code.
