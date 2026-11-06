---
title: "Catalog, publication, and inventory"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Distinguish products, variants, channel availability, stock locations, and concurrent inventory writes."
sources: ["products", "inventory", "inventory-set", "storefront-product", "storefront-variant", "events"]
repo_paths: ["apps/storefront/app/routes/product.tsx", "apps/mobile/App.tsx", "packages/commerce/src/index.ts"]
tags: ["shopify", "commerce"]
api_versions: ["2026-10"]
---

# Catalog, publication, and inventory

## Resource model

A product groups merchandising information; variants carry purchasable option combinations and connect to inventory items. Inventory levels relate inventory items to locations. Collection membership and sales-channel/market publication influence which catalog a buyer can see. An active Admin product is not automatically purchasable through every Storefront channel/market.

The local storefront reads products/variants; native currently takes the first available variant. Neither implements an inventory master system. Never infer an exact stock promise from a product-level availability flag alone.

## Inventory semantics

Shopify distinguishes available, committed, incoming, on-hand, and other inventory states. Available decrements and committed increases with orders under the supported lifecycle; fulfillment changes committed inventory. Do not treat every quantity as interchangeable or sum overlapping states incorrectly.

Choose whether a connector is authoritative for **absolute counts** or sends **deltas**. `inventorySetQuantities` is for a source-of-truth system; other integrations may need adjust/move semantics. Associate every update with the correct item/location, reason/reference, and verified shop.

## Critical version trap

The captured `2026-10` `inventorySetQuantities` reference says each quantity uses `changeFromQuantity` from 2026-04 onward. It updates only if the persisted value matches; passing explicit null opts out. Historical `compareQuantity` / `ignoreCompareQuantity` examples belong to earlier versions. Do not paste them into this app's API version. Re-fetch the current schema before implementation and handle stale-quantity errors by reconciliation.

Use mutation-specific idempotency where documented. Inventory writes are sensitive merchant operations and require appropriate authorization. Blind retries of deltas can double-count; blind absolute writes can overwrite newer sales/adjustments.

## Integration and QA

Use Events/webhooks for changes plus periodic reconciliation, not as an exactly-once ledger. Model publication/deletion and variant lifecycle, multi-location inventory, backorders/selling-when-out-of-stock, market availability, bundles, and race conditions.

Test a catalog item visible in Admin but unpublished to the buyer channel, a sold-out selected variant, multi-location stock, concurrent count changes, duplicate sync, removed product, and checkout after inventory changed. Keep UI availability provisional until cart/checkout accepts the purchase.

## Related notes

[[02-Architecture/Data Ownership]] · [[04-Admin/Rate Limits and Bulk Operations]] · [[06-Commerce/Orders Fulfillment and Returns]]

## Official sources

- [products](https://shopify.dev/docs/apps/build/products-and-pricing) · [[90-Sources/products]]
- [inventory](https://shopify.dev/docs/apps/build/orders-fulfillment/inventory-management-apps) · [[90-Sources/inventory]]
- [inventory-set](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/inventorySetQuantities) · [[90-Sources/inventory-set]]
- [storefront-product](https://shopify.dev/docs/api/storefront/2026-10/objects/Product) · [[90-Sources/storefront-product]]
- [storefront-variant](https://shopify.dev/docs/api/storefront/2026-10/objects/ProductVariant) · [[90-Sources/storefront-variant]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]

## Repository evidence

- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
