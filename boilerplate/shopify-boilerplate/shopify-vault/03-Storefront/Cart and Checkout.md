---
title: "Cart and checkout correctness"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use SDK cart handlers/forms, distinguish optimistic state, and hand off authoritative checkout."
sources: ["hydrogen-cart", "hydrogen-drawer", "storefront-cart-create", "storefront-cart-lines", "storefront-buyer", "hydrogen-account", "hydrogen-shoppay"]
repo_paths: ["apps/storefront/app/lib/cart.ts", "apps/storefront/app/lib/cart-handlers.ts", "apps/storefront/app/components/CartDrawer.tsx", "apps/storefront/app/routes/cart.tsx", "apps/storefront/app/root.tsx"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Cart and checkout correctness

## Local cart architecture

`lib/cart-handlers.ts` creates server handlers. `lib/cart.ts` derives `CartData` and React bindings from those handlers with `createCartComponents`. Root loader hydrates the provider with cart data; `CartDrawer.tsx` and the cart route consume the same state. Platform handlers own the cart endpoint and cookie handling, including progressive form submissions.

## Rules

A cart line identifies a selected variant and optional selling plan, quantity, and supported attributes. The full cart ID includes a secret-bearing component; treat it as buyer-specific data, not a safe analytics dimension. Keep cart state out of shared caches and never share it between requests/buyers.

Use actual form method/action so adding/updating can work before JavaScript. Retain pending states, scoped mutation errors, and per-line controls. Optimistic changes may show intended quantity immediately, but final money comes from Shopify. Avoid deriving discount/tax/shipping totals in the browser; show unconfirmed cost/pending state until revalidation completes.

Check transport errors, GraphQL errors, userErrors/warnings where returned, null results, and actual line state. Never show “Added” if a mutation failed. Handle removed/changed merchandise and quantity constraints with a recoverable UI that preserves user intent.

## Identity and checkout

Customer Account sign-in does not automatically link this repo's cart: the cart handlers currently have no `customerSession`. The official integration shares one coordinator between cart and account handler groups. Implement and test that explicitly before promising authenticated checkout or B2B cart identity.

Use the returned checkout URL or the supported Hydrogen checkout handoff; do not construct a fake success route or process card data in the storefront. Market, buyer, discounts, selling plans, and availability must remain consistent through handoff. Accelerated checkout has its own supported component/configuration; display of a payment badge is not provider activation.

## Cases to verify

First add without a cart; add twice; update/remove; sold-out transition; invalid discount; minimum/maximum quantities; session persistence across reload; JavaScript disabled; simultaneous requests; login/logout with a cart; expired cart; abandoned checkout; completed test order. Observe the authoritative order in Shopify before reporting successful commerce.

## Related notes

[[03-Storefront/Customer Accounts]] · [[06-Commerce/Discounts and Pricing]] · [[06-Commerce/Payments and Refunds]] · [[08-Operations/Verification Matrix]]

## Official sources

- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [hydrogen-drawer](https://shopify.dev/docs/storefronts/hydrogen/cart/cart-drawer) · [[90-Sources/hydrogen-drawer]]
- [storefront-cart-create](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartCreate) · [[90-Sources/storefront-cart-create]]
- [storefront-cart-lines](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartLinesAdd) · [[90-Sources/storefront-cart-lines]]
- [storefront-buyer](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartBuyerIdentityUpdate) · [[90-Sources/storefront-buyer]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [hydrogen-shoppay](https://shopify.dev/docs/storefronts/hydrogen/shop-pay) · [[90-Sources/hydrogen-shoppay]]

## Repository evidence

- [apps/storefront/app/lib/cart.ts](../../apps/storefront/app/lib/cart.ts)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)
- [apps/storefront/app/components/CartDrawer.tsx](../../apps/storefront/app/components/CartDrawer.tsx)
- [apps/storefront/app/routes/cart.tsx](../../apps/storefront/app/routes/cart.tsx)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
