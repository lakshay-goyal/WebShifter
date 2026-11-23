---
title: "Accessible commerce UI"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Preserve keyboard, focus, semantic state, progressive forms, and reduced motion."
sources: ["hydrogen-products", "hydrogen-cart", "hydrogen-drawer", "hydrogen-collections", "polaris"]
repo_paths: ["apps/storefront/app/root.tsx", "apps/storefront/app/lib/cart-drawer.ts", "apps/storefront/app/components/SearchDrawer.tsx", "apps/storefront/app/components/CartDrawer.tsx", "apps/storefront/app/app.css"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Accessible commerce UI

The root layout already provides a skip link and main-content target. Drawers use dialog patterns, focus helpers, semantic styles, and reduced-motion CSS. Product/cart forms have meaningful pending/error behavior. UI work should preserve these affordances and test them in context.

## Component contract

Use real buttons for actions and links for navigation; preserve modified-click behavior for product/filter links. Give inputs labels, errors associated with the affected field, accessible names for icon controls, and visible focus rings. Do not encode sold-out/sale/error states only by color. Keep disabled states consistent with actual commerce availability.

For product options, expose the group label, current selection, unavailable combinations, and keyboard interaction. A swatch needs a text name even if represented by color/image. For cart lines, announce useful updates without repeatedly reading the entire cart and do not replace the focused control on every optimistic update.

## Drawers and search

Opening a dialog should move focus meaningfully, trap it while modal, allow Escape, and restore focus to a sensible control. Keep cart, mobile-navigation, and search drawers coordinated so hidden content does not remain keyboard-active. Confirm fallback behavior if the browser lacks a particular CSS/dialog enhancement.

Predictive search needs labeled input, keyboard result navigation, clear loading/no-result state, and valid accessible relationships. Debounce/cancellation must not cause stale results to overwrite newer input. Filter drawers should retain user context after apply/clear and support back/forward navigation.

## Responsive and motion behavior

Test 200% zoom, narrow screens, long text, keyboard only, reduced motion, high contrast, missing images, and slow connections. Maintain touch targets and readable contrast for semantic statuses. Live regions should announce success only after authoritative state confirms it. Pending costs should be distinguishable from confirmed totals without inventing amounts.

Shopify-owned extension surfaces have separate component/accessibility contracts; do not paste custom storefront DOM into them. Native accessibility requires platform labels, roles, focus/announcement behavior, and device QA in addition to web checks.

Use human/manual verification for focus order and assistive technologies where changes affect interaction. Typechecking cannot prove accessible behavior.

## Related notes

[[03-Storefront/UI and Design Consistency]] · [[03-Storefront/Collections and Search]] · [[08-Operations/Verification Matrix]]

## Official sources

- [hydrogen-products](https://shopify.dev/docs/storefronts/hydrogen/products) · [[90-Sources/hydrogen-products]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [hydrogen-drawer](https://shopify.dev/docs/storefronts/hydrogen/cart/cart-drawer) · [[90-Sources/hydrogen-drawer]]
- [hydrogen-collections](https://shopify.dev/docs/storefronts/hydrogen/collections-search) · [[90-Sources/hydrogen-collections]]
- [polaris](https://shopify.dev/docs/api/polaris) · [[90-Sources/polaris]]

## Repository evidence

- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/lib/cart-drawer.ts](../../apps/storefront/app/lib/cart-drawer.ts)
- [apps/storefront/app/components/SearchDrawer.tsx](../../apps/storefront/app/components/SearchDrawer.tsx)
- [apps/storefront/app/components/CartDrawer.tsx](../../apps/storefront/app/components/CartDrawer.tsx)
- [apps/storefront/app/app.css](../../apps/storefront/app/app.css)
