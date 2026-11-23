---
title: "Discounts and authoritative pricing"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Keep product prices, compare-at messaging, discounts, catalogs, and final allocations consistent."
sources: ["discounts", "function-discounts", "activate-discount", "storefront-product", "selling-plans", "hydrogen-cart"]
repo_paths: ["apps/storefront/app/components/ProductCard.tsx", "apps/storefront/app/lib/money.ts", "apps/admin/extensions/discount-rules"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07", "2026-10"]
---

# Discounts and authoritative pricing

Product/variant price, compare-at price, market price, B2B catalog price, selling-plan allocation, discount application, shipping incentive, tax, and final checkout total are distinct concepts. UI should display the correct returned value for its context and avoid inventing a universal discount formula.

## Presentation

A product card may show a price range/minimum price and sale indication; the selected variant determines the product form's actual offer. A compare-at price is merchant merchandising data, not proof that a discount code is active. Validate currency compatibility and avoid subtracting values from different contexts/currencies.

Cart/checkout discounts are calculated by Shopify with eligibility, classes, combinations, allocation, rounding, selling plans, and shipping context. Render actual allocations/totals. A percentage badge is not evidence of final savings for every buyer.

## Backend choice

Use built-in discount resources for supported simple needs and app-backed Functions for supported custom logic. A Function needs its owning automatic/code discount resource, correct classes/schedule/combination settings, and merchant configuration. Admin-created prices/catalogs are separate from a discount function's calculated result.

## Configuration

Document eligible merchandise/buyer/market, thresholds, dates/timezone, limits, code entry, stacking, rounding/currency, and exclusion rules. Keep one rule contract across admin settings, Function input, promotion copy, and storefront feedback. A marketing service cannot safely “apply” a discount merely by changing displayed text.

## Verification

Test eligible/ineligible products and buyers, minimum/maximum thresholds, one-time/subscription/bundle items, multiple discounts, code errors, expired/scheduled rules, shipping discount, multiple markets, and accelerated checkout. Confirm returned allocations and final order totals. Test activation and disabling the resource as well as the code branch.

No client discount policy was selected by creating this vault. The generated Function's fixtures are examples until a merchant-approved rule is implemented and activated.

## Related notes

[[05-Extensions/Discount Function]] · [[03-Storefront/Money and Markets]] · [[03-Storefront/Cart and Checkout]]

## Official sources

- [discounts](https://shopify.dev/docs/apps/build/discounts) · [[90-Sources/discounts]]
- [function-discounts](https://shopify.dev/docs/api/functions/2026-07/discount) · [[90-Sources/function-discounts]]
- [activate-discount](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/discountAutomaticAppCreate) · [[90-Sources/activate-discount]]
- [storefront-product](https://shopify.dev/docs/api/storefront/2026-10/objects/Product) · [[90-Sources/storefront-product]]
- [selling-plans](https://shopify.dev/docs/api/storefront/2026-10/objects/SellingPlan) · [[90-Sources/selling-plans]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]

## Repository evidence

- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
- [apps/storefront/app/lib/money.ts](../../apps/storefront/app/lib/money.ts)
- [apps/admin/extensions/discount-rules](../../apps/admin/extensions/discount-rules)
