---
title: "Product pages and variant selection"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Preserve URL-addressable options, selected-variant state, availability, and real cart identities."
sources: ["hydrogen-products", "storefront-product", "storefront-variant", "storefront-cart-lines", "selling-plans"]
repo_paths: ["apps/storefront/app/routes/product.tsx", "apps/storefront/app/lib/product.ts", "apps/storefront/app/components/ProductCard.tsx"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Product pages and variant selection

## Current implementation

`routes/product.tsx` owns the product query, loader, selection URL helper, media, form, price, and related products. `lib/product.ts` creates React product bindings. The query includes option values, selectable variants, encoded existence/availability, selected options, prices, availability, quantity, SKU, and media. `ProductCard` uses a smaller reusable catalog fragment.

## Selection contract

An add-to-cart line uses a **ProductVariant GID**, not a Product GID or handle. Read incoming option selection using Hydrogen helpers, resolve the selected/first available variant, and build option URLs that preserve unrelated query parameters. Selection state must remain navigable through links, browser back/forward, and reload. Combined listings may select a different product handle; preserve the helper's behavior.

Display the selected variant's price, compare-at price, image, SKU, and availability. If selection is incomplete or unavailable, represent that state and prevent invalid add actions. Do not enable an option just because it appears in a static list; encoded availability and option values participate in the SDK state.

## UI and data edge cases

- Zero available variants, nonexistent option combinations, or an archived/unpublished product.
- A query for an unknown handle versus an upstream GraphQL failure.
- A selected variant with a different price/image than the first variant.
- Missing images/alt text, long option names, swatches without image/color, and combined listings.
- Inventory changes after the page was rendered. The cart mutation/checkout must still handle rejection.
- `requiresSellingPlan`: a subscription-only product needs a supported plan-selection flow, not a generic one-time cart line.
- Related products should not block the main product unnecessarily; measure before splitting or caching the query.

The current related-products selection queries generic products and excludes the active handle. It is not evidence of a recommendation engine. Metadata is currently generic; product-specific SEO is a separate enhancement.

## Changes and verification

Keep existing product providers/forms and option URL helpers during visual work. Add fields to the local fragment/query and re-run typed GraphQL checks. Verify keyboard selection, disabled states, deep links, variant-specific pricing, cart line identity, selling-plan behavior, and real checkout. Never compute final cart discounts or totals from displayed card values.

## Related notes

[[03-Storefront/Cart and Checkout]] · [[03-Storefront/Media and Performance]] · [[06-Commerce/Subscriptions and Bundles]] · [[03-Storefront/SEO and Discoverability]]

## Official sources

- [hydrogen-products](https://shopify.dev/docs/storefronts/hydrogen/products) · [[90-Sources/hydrogen-products]]
- [storefront-product](https://shopify.dev/docs/api/storefront/2026-10/objects/Product) · [[90-Sources/storefront-product]]
- [storefront-variant](https://shopify.dev/docs/api/storefront/2026-10/objects/ProductVariant) · [[90-Sources/storefront-variant]]
- [storefront-cart-lines](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartLinesAdd) · [[90-Sources/storefront-cart-lines]]
- [selling-plans](https://shopify.dev/docs/api/storefront/2026-10/objects/SellingPlan) · [[90-Sources/selling-plans]]

## Repository evidence

- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
- [apps/storefront/app/lib/product.ts](../../apps/storefront/app/lib/product.ts)
- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
