---
title: "Storefront analytics and consent"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Coordinate ShopifyScripts, identity, confirmed commerce events, privacy, and pixel destinations."
sources: ["hydrogen-analytics", "customer-privacy", "storefront-events", "pixels", "checkout-kit-lifecycle"]
repo_paths: ["apps/storefront/app/root.tsx", "apps/storefront/app/lib/shop.ts", "apps/storefront/app/components/AnalyticsTrackers.tsx", "apps/admin/extensions/analytics-pixel/src/index.js"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Storefront analytics and consent

## Existing wiring

Root layout renders `ShopifyScripts` once when root loader data is available. `resolveShopIdentity` uses the queried shop ID and configured storefront ID. Mock mode disables Shopify analytics; a real store without a storefront ID also uses headless/local identity behavior. `AnalyticsTrackers.tsx` publishes page/resource/cart signals.

Official current guidance requires working Storefront proxy/request handlers and Shopify response cookies for checkout/session continuity. A tracker component alone is insufficient.

## Event correctness

Publish one page-view event per intended navigation. Resource views should use the actual product/collection/search data. Cart tracking should compare confirmed cart state, not duplicate events from optimistic and revalidated snapshots. Custom cart queries need the fields expected by the tracker, including `updatedAt`, lines, and per-quantity costs.

Avoid multiple analytics stacks independently sending the same conversion to a destination. Define event ownership, identifiers, consent, attribution fields, deduplication, and server-versus-client conversion responsibilities. Mobile Checkout Kit v4 does not relay web pixel events; do not assume web and native event streams are identical.

## Consent ownership

Use Shopify Customer Privacy behavior or an explicitly integrated consent manager. Third-party script loading and cookie writes must follow the actual consent state. A destination's setup phase is not automatically consent-gated. Represent unknown consent as pending; do not silently convert it to denial/acceptance. Map the supported purposes and withdrawal behavior.

The repo's `analyticsConsent` currently contains country/language as well as mode. The current Hydrogen guide says consent config accepts mode and optional setup, with locale supplied through `i18n`. Record this discrepancy and validate installed types before changing implementation.

## Verification

Test first visit, choice/withdrawal, reload, multiple routes, cart add/update/remove, checkout handoff, blocked cookies, missing storefront ID, mock mode, and two markets. Confirm no premature vendor requests or duplicate page/conversion events. Protect payloads from customer identifiers and cart secrets unless explicitly needed and authorized.

A web pixel must also be created/activated with appropriate app scopes and merchant settings; publishing the extension bundle does not activate the destination.

## Related notes

[[05-Extensions/Web Pixels]] · [[08-Operations/Privacy and Data Lifecycle]] · [[03-Storefront/Mobile and Checkout Kit]]

## Official sources

- [hydrogen-analytics](https://shopify.dev/docs/storefronts/hydrogen/analytics) · [[90-Sources/hydrogen-analytics]]
- [customer-privacy](https://shopify.dev/docs/api/customer-privacy) · [[90-Sources/customer-privacy]]
- [storefront-events](https://shopify.dev/docs/api/storefront-events-and-actions) · [[90-Sources/storefront-events]]
- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]

## Repository evidence

- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/components/AnalyticsTrackers.tsx](../../apps/storefront/app/components/AnalyticsTrackers.tsx)
- [apps/admin/extensions/analytics-pixel/src/index.js](../../apps/admin/extensions/analytics-pixel/src/index.js)
