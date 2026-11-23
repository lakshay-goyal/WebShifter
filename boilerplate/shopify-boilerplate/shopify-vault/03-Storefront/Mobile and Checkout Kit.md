---
title: "Mobile storefront and Checkout Kit v4"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Native Storefront cart creation, Checkout Kit lifecycle, OAuth gaps, and build constraints."
sources: ["mobile-overview", "checkout-kit", "checkout-kit-lifecycle", "checkout-kit-auth", "checkout-kit-preload", "checkout-kit-upgrade", "checkout-kit-privacy"]
repo_paths: ["apps/mobile/App.tsx", "apps/mobile/AGENTS.md", "apps/mobile/package.json", "apps/mobile/app.json", "packages/commerce/src/index.ts", "packages/checkout-kit-protocol/README.md"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Mobile storefront and Checkout Kit v4

## Existing screen

`apps/mobile/App.tsx` loads the first 20 published products through `@agency/commerce`, picks the first available variant, creates a one-line cart, validates userErrors/cart quantity, and presents `cart.checkoutUrl` through Checkout Kit 4.0.0. It handles complete/fail/dismiss by clearing busy state, and displays failures. It does not implement rich variant selection, cart persistence, customer OAuth, or order-history screens.

Expo 58, React Native 0.88.1, and React 19.3.0 are local dependency facts. Read Expo 58 docs before changing native APIs. `apps/mobile/AGENTS.md` prefers Expo Router, but the actual scaffold currently uses `App.tsx`; do not claim routing is already migrated.

## Public data and identity

Only `EXPO_PUBLIC_*` public Storefront values belong in native configuration. These are bundled and inspectable. Use public Storefront APIs, buyer OAuth with PKCE where appropriate, registered redirect URLs, and OS secure storage for sensitive buyer tokens. Never embed an app secret, Admin/private Storefront token, model credential, or agency integration key.

Authenticated checkout requires explicitly connecting buyer identity using the documented current flow. Do not assume logging into an unrelated webview shares the native customer's account session. Handle token expiry/revocation and logout without leaking identities between buyers.

## v4 lifecycle

Checkout Kit exposes start/update/complete/fail/dismiss. Complete indicates checkout completion; dismiss only means the UI closed. Recoverable checkout problems appear in state updates; a fatal fail closes checkout and is generally followed by dismiss. A retry may need a fresh checkout URL after dismissal; pre-presentation failures can be different. The initial screen only covers part of this lifecycle.

Do not reset the cart or claim a paid order on dismissal. Keep fulfillment/conversion truth in authoritative server/order events. v4 does not relay web pixel events; design native journey analytics separately and respect consent.

## Build and dependency caveat

Checkout Kit needs a native development build; Expo Go is insufficient. Rebuild after native dependency changes. Offsite payment return needs correctly configured iOS Universal Links / Android App Links on a custom HTTPS domain; the captured guide says these are unavailable on `*.myshopify.com` domains. Verify the well-known association files and app link routing, not merely an Expo custom scheme. The repo includes `packages/checkout-kit-protocol` as a resolution shim for an upstream package issue recorded locally. Recheck exact npm/package contents before removing it; do not treat a newer doc page as proof the pinned dependency has changed.

Verify iOS and Android success, abandonment, network/fatal errors, stale cart, offsite return, buyer login/logout, locale/currency, deep links, accessibility, and authoritative test order. Local TypeScript success cannot replace device QA.

## Related notes

[[09-Playbooks/Build a Mobile Feature]] · [[03-Storefront/Cart and Checkout]] · [[01-Repository/Version Matrix]]

## Official sources

- [mobile-overview](https://shopify.dev/docs/storefronts/mobile) · [[90-Sources/mobile-overview]]
- [checkout-kit](https://shopify.dev/docs/storefronts/mobile/checkout-kit) · [[90-Sources/checkout-kit]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]
- [checkout-kit-auth](https://shopify.dev/docs/storefronts/mobile/checkout-kit/authenticate-checkouts) · [[90-Sources/checkout-kit-auth]]
- [checkout-kit-preload](https://shopify.dev/docs/storefronts/mobile/checkout-kit/preloading) · [[90-Sources/checkout-kit-preload]]
- [checkout-kit-upgrade](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4) · [[90-Sources/checkout-kit-upgrade]]
- [checkout-kit-privacy](https://shopify.dev/docs/storefronts/mobile/checkout-kit/privacy-compliance) · [[90-Sources/checkout-kit-privacy]]

## Repository evidence

- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [apps/mobile/AGENTS.md](../../apps/mobile/AGENTS.md)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [apps/mobile/app.json](../../apps/mobile/app.json)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
- [packages/checkout-kit-protocol/README.md](../../packages/checkout-kit-protocol/README.md)
