---
title: "POS, channels, and omnichannel consistency"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Coordinate publication, locations, staff/device authority, inventory, and channel-specific APIs."
sources: ["pos-extensions", "products", "inventory", "function-validation", "subscriptions", "bundles"]
repo_paths: ["apps/admin/extensions/pos-tools/shopify.extension.toml", "apps/admin/extensions/pos-tools/src/Action.jsx", "apps/admin/extensions/pos-tools/src/Block.jsx"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07", "2026-10"]
---

# POS, channels, and omnichannel consistency

## POS scaffold

`pos-tools` declares product-details action and block targets at `2026-10`, using Preact-based generated files. It does not implement a complete in-store workflow. Use the target's supported APIs, components, device/app-version requirements, and permissions instead of storefront DOM or checkout extension APIs.

A useful POS feature needs the product/cart context, staff/merchant authorization, location mapping, connectivity/failure behavior, and device placement. Do not assume offline execution or data availability unless the exact POS API documents it.

## Channels and publication

Admin product existence, online-store publication, Hydrogen/headless channel publication, native storefront tokens, market catalogs, and POS availability are related but separate. A product missing from a storefront might be a channel/publication problem rather than a broken query. Conversely, an Admin read does not prove buyer availability.

A dedicated sales-channel app has additional distribution, onboarding, publication, listing, order/attribution, and merchant management requirements. There is no full sales-channel app implemented in this repo. Treat it as a separate architecture task if a client needs one.

## Shared commerce state

Use Shopify IDs and location-aware inventory/fulfillment models. Cart validation and Functions have documented surface compatibility; do not assume a rule scoped to “online” from a cart attribute will exclude POS. Subscription/bundle support also varies by surface. Confirm target support before sharing business logic.

## Verification

Install/enable the POS extension on a supported test device; test product detail action/block visibility, permissions, location, empty/unavailable context, network failures, cart change, and the resulting order/inventory state. Compare headless and POS availability/pricing where the client expects parity, while preserving intentional catalog differences.

Use authorized backend changes for inventory/customer/order operations and keep staff/buyer/shop identity separate. Record actual device evidence and rollback/placement removal steps; a web bundle build cannot verify POS behavior.

## Related notes

[[05-Extensions/UI Extension Surfaces]] · [[06-Commerce/Catalog and Inventory]] · [[06-Commerce/Markets and B2B]]

## Official sources

- [pos-extensions](https://shopify.dev/docs/api/pos-ui-extensions/2026-10) · [[90-Sources/pos-extensions]]
- [products](https://shopify.dev/docs/apps/build/products-and-pricing) · [[90-Sources/products]]
- [inventory](https://shopify.dev/docs/apps/build/orders-fulfillment/inventory-management-apps) · [[90-Sources/inventory]]
- [function-validation](https://shopify.dev/docs/api/functions/2026-07/cart-and-checkout-validation) · [[90-Sources/function-validation]]
- [subscriptions](https://shopify.dev/docs/apps/build/purchase-options/subscriptions) · [[90-Sources/subscriptions]]
- [bundles](https://shopify.dev/docs/apps/build/product-merchandising/bundles) · [[90-Sources/bundles]]

## Repository evidence

- [apps/admin/extensions/pos-tools/shopify.extension.toml](../../apps/admin/extensions/pos-tools/shopify.extension.toml)
- [apps/admin/extensions/pos-tools/src/Action.jsx](../../apps/admin/extensions/pos-tools/src/Action.jsx)
- [apps/admin/extensions/pos-tools/src/Block.jsx](../../apps/admin/extensions/pos-tools/src/Block.jsx)
