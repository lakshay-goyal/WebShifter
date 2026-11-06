---
title: "Merchant service selection"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Choose services by business requirements and integration cost; the starter does not activate them."
sources: ["apps-overview", "orders", "markets", "subscriptions", "bundles", "payments", "discounts"]
repo_paths: ["docs/activation.md", "README.md"]
tags: ["shopify", "commerce"]
api_versions: []
---

# Merchant service selection

Choose merchant capabilities per client rather than installing every available app into a boilerplate. A service choice needs business ownership, plan/region eligibility, API/scopes, data model, consent/retention, operations, cost, failure handling, and a real end-to-end acceptance flow.

| Service | Shopify owner / integration | Repo status / next reading |
|---|---|---|
| Catalog and merchandising | Products, variants, collections, publications, custom data | Basic reads; [[06-Commerce/Catalog and Inventory]] |
| Inventory / ERP / warehouse | Inventory items/levels/locations and fulfillment workflows | No sync; [[06-Commerce/Catalog and Inventory]] |
| Orders / fulfillment / returns | Orders, fulfillment orders, shipment/return/refund lifecycle | No production connector; [[06-Commerce/Orders Fulfillment and Returns]] |
| Payments / refunds | Merchant provider setup and supported Admin payment/refund APIs | No provider implementation; [[06-Commerce/Payments and Refunds]] |
| Shipping / tax / duties | Merchant locations/profiles/zones/rates and checkout calculation | Rule scaffold only; [[06-Commerce/Shipping Tax and Duties]] |
| Discounts / pricing | Shopify discounts, price lists/catalogs, Functions | Generated Function only; [[06-Commerce/Discounts and Pricing]] |
| Markets / B2B | Market configuration, customer/company identity and catalogs | Fixed default locale; [[06-Commerce/Markets and B2B]] |
| Subscriptions / bundles | Selling plans/contracts or bundle models/Cart Transform | No lifecycle module; [[06-Commerce/Subscriptions and Bundles]] |
| Marketing / CRM / analytics | Consent + pixels + messaging/service integration | Pixel scaffold; [[06-Commerce/Marketing CRM and Loyalty]] |
| POS / omnichannel | Locations, POS device/extensions, channel publication | Target scaffolds; [[06-Commerce/POS and Sales Channels]] |
| Support / loyalty / reviews | Client-selected service and identity/integration contract | Absent; [[06-Commerce/Marketing CRM and Loyalty]] |
| App monetization | App billing/distribution/entitlement model | Absent; [[04-Admin/App Billing and Distribution]] |

## Decision record

Capture the selected service, reasons, alternatives, required merchant setup, data owners, scopes/protected-data review, runtime/network requirements, synchronization model, outage impact, migration/export path, and rollback. Mark unresolved eligibility as a dependency before promising a delivery date.

Avoid putting every workflow on the synchronous checkout path. Functions can enforce supported rules, Shopify checkout calculates authoritative money, and durable jobs handle ERP/CRM/AI work. Use Flow where the merchant needs configurable orchestration, with a verified connector endpoint.

No vendor recommendation is implied by this table. Research actual service documentation and current commercial/technical constraints when making a client choice, then ingest those sources into the vault.

## Related notes

[[09-Playbooks/Integrate an External Service]] · [[02-Architecture/Surface Selection]] · [[01-Repository/Capability Matrix]]

## Official sources

- [apps-overview](https://shopify.dev/docs/apps/build) · [[90-Sources/apps-overview]]
- [orders](https://shopify.dev/docs/apps/build/orders-fulfillment) · [[90-Sources/orders]]
- [markets](https://shopify.dev/docs/apps/build/markets) · [[90-Sources/markets]]
- [subscriptions](https://shopify.dev/docs/apps/build/purchase-options/subscriptions) · [[90-Sources/subscriptions]]
- [bundles](https://shopify.dev/docs/apps/build/product-merchandising/bundles) · [[90-Sources/bundles]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]
- [discounts](https://shopify.dev/docs/apps/build/discounts) · [[90-Sources/discounts]]

## Repository evidence

- [docs/activation.md](../../docs/activation.md)
- [README.md](../../README.md)
