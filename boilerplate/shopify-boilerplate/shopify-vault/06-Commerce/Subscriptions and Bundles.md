---
title: "Subscriptions, selling plans, and bundles"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Model recurring contracts and bundle component inventory rather than adding cosmetic purchase options."
sources: ["subscriptions", "selling-plans", "bundles", "cart-transform", "function-discounts"]
repo_paths: ["apps/storefront/app/routes/product.tsx", "apps/admin/extensions"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07", "2026-10"]
---

# Subscriptions, selling plans, and bundles

## Subscriptions

Selling plans describe purchase options; the cart line uses a supported selling-plan identity/allocation. Subscription contracts represent the ongoing arrangement and billing/delivery lifecycle. A recurring-frequency dropdown alone does not implement subscription billing, contract changes, cancellation, failed-payment recovery, customer management, or disclosures.

Select a merchant subscription service or implement the approved APIs/permissions and full lifecycle. Respect `requiresSellingPlan` and the returned allocation/pricing. The current product query reads this flag but the starter does not provide a complete subscription selection/contract module. Verify checkout/payment compatibility and supported surfaces; POS/draft-order support has specific limitations.

## Bundles

Choose the bundle model: fixed components, multipack, or supported customized bundle behavior. Shopify Bundles/product relationships and Cart Transform-based approaches have different constraints. The current docs require appropriate component semantics such as `requiresComponents` for applicable parent variants. A visual “bundle” that merely adds unrelated cart lines may not give correct component inventory, returns, pricing, or fulfillment behavior.

No Cart Transform extension is present in the 14 local scaffolds. A reference captured in this vault is implementation context, not an installed Function. Adding it requires its own eligibility, generation/configuration, activation, and tests.

## Cross-service consistency

Subscription/bundle lines affect discount eligibility, quantity changes, shipping, inventory, tax, order/fulfillment records, refunds/returns, analytics, and mobile checkout. Define shared cart-line contracts and do not strip selling-plan/component data in a generic integration transform.

## Verification

For subscriptions: eligible plans/variants, plan-specific prices, subscription-only products, first order, recurring lifecycle, cancellation/change, failure/recovery, and supported wallets/surfaces. For bundles: component stock, sold-out components, quantity rules, discounts, line presentation, split fulfillment, returns/refunds, and authoritative order contents.

Keep buyer approval clear for recurring terms and consequential contract changes. Add service-specific official documentation when a provider is selected.

## Related notes

[[03-Storefront/Products and Variants]] · [[06-Commerce/Catalog and Inventory]] · [[06-Commerce/Orders Fulfillment and Returns]]

## Official sources

- [subscriptions](https://shopify.dev/docs/apps/build/purchase-options/subscriptions) · [[90-Sources/subscriptions]]
- [selling-plans](https://shopify.dev/docs/api/storefront/2026-10/objects/SellingPlan) · [[90-Sources/selling-plans]]
- [bundles](https://shopify.dev/docs/apps/build/product-merchandising/bundles) · [[90-Sources/bundles]]
- [cart-transform](https://shopify.dev/docs/api/functions/2026-07/cart-transform) · [[90-Sources/cart-transform]]
- [function-discounts](https://shopify.dev/docs/api/functions/2026-07/discount) · [[90-Sources/function-discounts]]

## Repository evidence

- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
- [apps/admin/extensions](../../apps/admin/extensions)
