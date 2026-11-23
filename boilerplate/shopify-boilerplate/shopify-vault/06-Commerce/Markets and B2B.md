---
title: "Markets and B2B commerce"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Link merchant segmentation/catalogs with authenticated buyer context and localized storefront behavior."
sources: ["markets", "b2b", "hydrogen-markets", "customer-api", "storefront-buyer", "function-payment"]
repo_paths: ["apps/storefront/app/lib/shop.ts", "apps/storefront/app/lib/customer-account.ts", "apps/storefront/app/lib/cart-handlers.ts"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07", "2026-10"]
---

# Markets and B2B commerce

Markets define targeted buying experiences; they are not merely currency selectors. Current Shopify guidance includes geographic and other market conditions/catalogs. Buyer-facing UI should ask for actual country/region/language where appropriate rather than expose internal merchant group names.

## B2B model

Companies, company locations, contacts, assigned catalogs, permissions, payment terms, and buyer identity cooperate to determine an eligible B2B purchase. Catalogs attach to company locations in the documented model. A business-email field or a URL flag is not authorization to see company pricing.

Verify the actual merchant plan, API access, development-store eligibility, and current B2B capabilities before promising support. Do not normalize every limitation to a universal Plus statement from memory; consult the current selected feature docs.

## Headless requirements

Authenticate the buyer with supported Customer Account flows, resolve authorized company/location context, apply the correct buyer/market/catalog context to Storefront queries and carts, and keep caches private/partitioned where prices or availability differ. Preserve checkout terms/review behavior through handoff.

The starter currently has a fixed US/EN storefront, partial locale query coverage, and no implemented B2B company/catalog module. Its account handlers also are not yet connected to cart identity. B2B is therefore a planned integration, not a ready switch in configuration.

## Admin and operations

Use authorized Admin APIs to manage companies/catalog assignments only within granted scopes and merchant permission. External ERP account mappings need tenant isolation, lifecycle sync, deletion policy, and conflict rules. Do not overwrite a company location from an unverified buyer input.

## QA

Test anonymous vs signed-in retail vs authorized company buyers, multiple company locations, unauthorized company access, catalog exclusions, negotiated prices, payment terms/review, market changes, cart identity, and logout. Confirm no B2B price leaks through a shared cache or analytics payload. Verify actual order company/location association.

## Related notes

[[03-Storefront/Money and Markets]] · [[03-Storefront/Customer Accounts]] · [[02-Architecture/Caching and Consistency]]

## Official sources

- [markets](https://shopify.dev/docs/apps/build/markets) · [[90-Sources/markets]]
- [b2b](https://shopify.dev/docs/apps/build/b2b) · [[90-Sources/b2b]]
- [hydrogen-markets](https://shopify.dev/docs/storefronts/hydrogen/markets) · [[90-Sources/hydrogen-markets]]
- [customer-api](https://shopify.dev/docs/api/customer/2026-10) · [[90-Sources/customer-api]]
- [storefront-buyer](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartBuyerIdentityUpdate) · [[90-Sources/storefront-buyer]]
- [function-payment](https://shopify.dev/docs/api/functions/2026-07/payment-customization) · [[90-Sources/function-payment]]

## Repository evidence

- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/lib/customer-account.ts](../../apps/storefront/app/lib/customer-account.ts)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)
