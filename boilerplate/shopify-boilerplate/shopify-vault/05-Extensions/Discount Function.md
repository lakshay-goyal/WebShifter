---
title: "Discount Function rules"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Coordinate line/order/shipping discount classes, combinations, configuration, and activation."
sources: ["function-discounts", "activate-discount", "discounts", "storefront-cart-create"]
repo_paths: ["apps/admin/extensions/discount-rules/shopify.extension.toml", "apps/admin/extensions/discount-rules/src/cart_lines_discounts_generate_run.ts", "apps/admin/extensions/discount-rules/src/cart_delivery_options_discounts_generate_run.ts", "apps/admin/extensions/discount-rules/tests/default.test.js"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Discount Function rules

`discount-rules` declares `cart.lines.discounts.generate.run` and `cart.delivery-options.discounts.generate.run`, both at `2026-07`. The generated source/fixtures cover multiple discount-class paths. Read the source before interpreting any example percentage or eligibility as a real client rule.

## Design the rule

Specify eligible products/variants/collections, buyer segments/companies if supported, markets/currencies, quantities/subtotals, dates, discount classes, combination policy, and merchant configuration. Product/order discounts and delivery discounts have different targets/operations. Match supported classes and output structures rather than treating every discount as a price override.

Use supported input fields and precomputed/metafield configuration. Validate decimal/currency and zero/boundary cases. A displayed “10% off” message must match the activated discount resource and actual returned allocations. Do not duplicate server rules in a browser price calculator.

## Configuration and activation

An uploaded Function is not an enabled discount. Create the appropriate automatic/app discount resource with its Function reference, allowed discount classes, schedule, combination rules, and configuration. The exact mutation input/function reference must come from the `2026-10` Admin schema; do not guess whether an ID or handle is expected from older examples. Inspect returned userErrors and enabled/scheduled state.

## Tests

Cover no lines/no delivery groups, nonqualifying merchandise, qualifying product/order/shipping classes, multiple candidates, stacking/combination settings, thresholds, zero/negative/invalid configuration, multiple currencies, selling plans, bundles, accelerated checkout, and unavailable context. Preserve existing meaningful fixture cases and add business-specific ones.

Verify a real eligible cart and an ineligible cart after activation. Confirm Shopify cart/checkout allocations and totals, not merely a promotional banner. Test multiple discounts and scheduled start/end behavior. Rollback disables/restores the owning discount resource as well as code if needed.

## Related notes

[[05-Extensions/Function Activation]] · [[06-Commerce/Discounts and Pricing]] · [[03-Storefront/Cart and Checkout]]

## Official sources

- [function-discounts](https://shopify.dev/docs/api/functions/2026-07/discount) · [[90-Sources/function-discounts]]
- [activate-discount](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/discountAutomaticAppCreate) · [[90-Sources/activate-discount]]
- [discounts](https://shopify.dev/docs/apps/build/discounts) · [[90-Sources/discounts]]
- [storefront-cart-create](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartCreate) · [[90-Sources/storefront-cart-create]]

## Repository evidence

- [apps/admin/extensions/discount-rules/shopify.extension.toml](../../apps/admin/extensions/discount-rules/shopify.extension.toml)
- [apps/admin/extensions/discount-rules/src/cart_lines_discounts_generate_run.ts](../../apps/admin/extensions/discount-rules/src/cart_lines_discounts_generate_run.ts)
- [apps/admin/extensions/discount-rules/src/cart_delivery_options_discounts_generate_run.ts](../../apps/admin/extensions/discount-rules/src/cart_delivery_options_discounts_generate_run.ts)
- [apps/admin/extensions/discount-rules/tests/default.test.js](../../apps/admin/extensions/discount-rules/tests/default.test.js)
