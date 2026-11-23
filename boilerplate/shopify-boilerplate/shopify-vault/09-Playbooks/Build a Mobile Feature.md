---
title: "Playbook — build a mobile feature"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "Respect Expo 58, native Checkout Kit, public credentials, and current scaffold navigation."
sources: ["mobile-overview", "checkout-kit", "checkout-kit-auth", "checkout-kit-lifecycle", "checkout-kit-payments", "checkout-kit-upgrade"]
repo_paths: ["apps/mobile/AGENTS.md", "apps/mobile/package.json", "apps/mobile/App.tsx", "apps/mobile/app.json", "packages/checkout-kit-protocol/README.md"]
tags: ["shopify", "playbooks"]
api_versions: []
---

# Playbook — build a mobile feature

## Preflight

Read `apps/mobile/AGENTS.md`, the actual Expo major in `package.json`, and matching Expo 58 official documentation before native/API changes. Use the project's Bun command conventions and Expo's version-aware package installer for Expo-compatible packages. Inspect `App.tsx`; Expo Router is an instruction/preferred direction, not currently implemented routing.

## Design

Define catalog/variant/cart/account/checkout states and which pure contracts can be shared in `packages/commerce`. Keep public Storefront operations separate from Hydrogen server clients and Admin APIs. No private/Admin/model credentials belong in native configuration. Buyer OAuth needs supported PKCE/redirects and secure storage; do not use an app secret.

## Implement

Use generated/validated operation types rather than expanding unchecked generic response assertions. Check HTTP, GraphQL errors, userErrors, null/expired cart, selected variant, and actual checkout URL. Present through Checkout Kit v4 and handle complete/fail/dismiss plus start/update where the feature needs them. Do not clear cart or report purchase on dismiss alone.

For navigation, plan an explicit Router migration if adding multi-screen flows under the local instruction; do not silently invent `src/app` screens while leaving the old root disconnected. Configure identifiers/scheme/deep links in app config. Native module changes require development binaries and rebuilds, not Expo Go or OTA alone.

## Verify

Run typecheck and required lint/doctor checks that are configured/appropriate, and record missing scripts rather than claiming they ran. Test iOS and Android device/simulator flows, offline/error, stale cart, OAuth return/logout, offsite payment, accessibility, locale/currency, and the authoritative Shopify order.

Recheck the protocol shim against exact upstream metadata before changing Checkout Kit dependencies. Preserve separate React versions across apps unless a compatibility task explicitly changes them.

## Related notes

[[03-Storefront/Mobile and Checkout Kit]] · [[01-Repository/Version Matrix]] · [[08-Operations/Verification Matrix]]

## Official sources

- [mobile-overview](https://shopify.dev/docs/storefronts/mobile) · [[90-Sources/mobile-overview]]
- [checkout-kit](https://shopify.dev/docs/storefronts/mobile/checkout-kit) · [[90-Sources/checkout-kit]]
- [checkout-kit-auth](https://shopify.dev/docs/storefronts/mobile/checkout-kit/authenticate-checkouts) · [[90-Sources/checkout-kit-auth]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]
- [checkout-kit-payments](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/offsite-payments) · [[90-Sources/checkout-kit-payments]]
- [checkout-kit-upgrade](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4) · [[90-Sources/checkout-kit-upgrade]]

## Repository evidence

- [apps/mobile/AGENTS.md](../../apps/mobile/AGENTS.md)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [apps/mobile/app.json](../../apps/mobile/app.json)
- [packages/checkout-kit-protocol/README.md](../../packages/checkout-kit-protocol/README.md)
