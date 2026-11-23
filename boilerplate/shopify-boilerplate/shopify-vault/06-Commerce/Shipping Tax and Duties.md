---
title: "Shipping, tax, and duties"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Merchant configuration and authoritative checkout calculations must agree with storefront messaging."
sources: ["shipping", "function-delivery", "hydrogen-cart", "markets", "payments"]
repo_paths: ["apps/admin/extensions/delivery-rules", "docs/activation.md"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07"]
---

# Shipping, tax, and duties

## Shipping responsibilities

Merchant locations, inventory, shipping profiles/zones, available carriers/rates, local delivery/pickup, and destination eligibility determine real checkout options. A Delivery Customization Function hides/reorders/renames supported returned options; it does not automatically provision a carrier or calculate a new rate.

Checkout UI can collect/display supported shipping information within target and plan constraints. POS, local pickup, pickup points, subscriptions, bundles, and multi-location carts may have different behavior. Test each selected service rather than promising every delivery method from a generic UI.

## Tax and duties

Treat tax/duty calculation as part of merchant Shopify configuration and supported providers. This vault provides engineering integration guidance, not jurisdictional tax advice. A client needs its actual registrations/settings, product taxability, destination rules, and chosen provider configuration verified through current merchant guidance.

Render Shopify-returned estimated/confirmed amounts and labels. Avoid computing a “final” tax, currency conversion, duty, or delivered price in the browser. Cart estimates can change after the buyer supplies an address, chooses shipping, or enters checkout. Preserve clear estimated/pending states.

## Service composition

ERP/warehouse location mappings must match Shopify item/location data. Shipping options depend on availability and delivery groups. A threshold discount may alter totals, but shipping incentives should be implemented by the proper discount/delivery contract and verified in checkout. Keep slow carrier/ERP/AI integrations out of the normal synchronous storefront render path unless the chosen Shopify capability requires them.

## Test matrix

Use representative supported/unsupported destinations, local and international addresses, missing/partial address during wallets, multiple delivery groups, pickup, free-shipping eligibility, discount combinations, subscription/bundle items, and currencies. Confirm the final checkout/order amounts and selected delivery method.

The template has no complete carrier/tax connector or merchant tax setup. Add exact provider and Shopify tax/rate documentation when implementing a client's specific service, then record settings/eligibility/verification without storing production secrets in the vault.

## Related notes

[[05-Extensions/Delivery and Payment Functions]] · [[06-Commerce/Catalog and Inventory]] · [[06-Commerce/Discounts and Pricing]]

## Official sources

- [shipping](https://shopify.dev/docs/apps/build/checkout/delivery-shipping) · [[90-Sources/shipping]]
- [function-delivery](https://shopify.dev/docs/api/functions/2026-07/delivery-customization) · [[90-Sources/function-delivery]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [markets](https://shopify.dev/docs/apps/build/markets) · [[90-Sources/markets]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]

## Repository evidence

- [apps/admin/extensions/delivery-rules](../../apps/admin/extensions/delivery-rules)
- [docs/activation.md](../../docs/activation.md)
