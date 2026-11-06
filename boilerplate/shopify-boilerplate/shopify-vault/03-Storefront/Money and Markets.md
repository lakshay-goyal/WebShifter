---
title: "Money, localization, and Markets"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Resolve one market per request and use Shopify-returned prices across browsing and checkout."
sources: ["hydrogen-markets", "storefront-localization", "markets", "hydrogen-data", "b2b"]
repo_paths: ["apps/storefront/app/lib/shop.ts", "apps/storefront/app/lib/root-layout.ts", "apps/storefront/app/lib/money.ts", "apps/storefront/app/root.tsx", "apps/storefront/app/lib/collection.ts", "apps/storefront/app/lib/search.ts"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Money, localization, and Markets

## Current gap

`storefrontConfig.i18n` is fixed to US/EN. The root layout query declares country/language and `@inContext`; product, collection, and search queries currently do not. The current helpers therefore do not establish a complete multi-market storefront. `formatPrice` defaults to `en-US`, and document language is currently `en`.

## Consistent market contract

Choose explicit domain/subdomain/path or preference rules and resolve a valid country/language once per request with a default. Pass it to `createShopifyRequestContext`, use that context for the same buyer client/handlers, and make market-dependent queries declare the variables plus `@inContext`. Hydrogen supplies declared locale variables from context; it does not insert the directive.

Align product availability, pricing, translated content, navigation URLs, predictive-search links, route templates, document language, `ShopifyScripts.i18n`, formatting locale, cart buyer country, and checkout. Path-prefixed markets need matching route definitions and link generation; setting country in an environment file alone is not routing.

## Money handling

Amounts are decimal strings paired with currency codes. Render the selected variant or Shopify cart cost, formatted through the existing money helper/SDK. Do not compute currency conversion, final discounts, tax, or duties in UI. Compare monetary values only when currencies are compatible; a minimum-price card is not a selected-variant price.

Use the buyer market's locale for formatting rather than assuming two decimal places, a dollar prefix, or Western separators. Zero-decimal currencies and formatted currency symbols need explicit cases. B2B catalogs/customer context can further affect available products/prices; never reuse a global anonymous cache for company-specific data.

## Activation and QA

Merchant Markets, languages, domain configuration, catalogs/publications, shipping destinations, payment methods, and tax settings all affect the actual result. Test at least two configured markets with different currency/language, variant prices, cart identity, checkout destination, account history, canonical/hreflang, redirects, and consent. A visually localized header with default-market product queries is incomplete.

## Related notes

[[06-Commerce/Markets and B2B]] · [[02-Architecture/Caching and Consistency]] · [[03-Storefront/SEO and Discoverability]]

## Official sources

- [hydrogen-markets](https://shopify.dev/docs/storefronts/hydrogen/markets) · [[90-Sources/hydrogen-markets]]
- [storefront-localization](https://shopify.dev/docs/api/storefront/2026-10/queries/localization) · [[90-Sources/storefront-localization]]
- [markets](https://shopify.dev/docs/apps/build/markets) · [[90-Sources/markets]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [b2b](https://shopify.dev/docs/apps/build/b2b) · [[90-Sources/b2b]]

## Repository evidence

- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/lib/root-layout.ts](../../apps/storefront/app/lib/root-layout.ts)
- [apps/storefront/app/lib/money.ts](../../apps/storefront/app/lib/money.ts)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/lib/collection.ts](../../apps/storefront/app/lib/collection.ts)
- [apps/storefront/app/lib/search.ts](../../apps/storefront/app/lib/search.ts)
