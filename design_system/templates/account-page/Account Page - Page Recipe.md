---
id: account-page
type: template
status: reference
version: 0.5.0
---
# Account page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/account-page-reference.html)

## Outline

Account heading → section navigation → profile → recent orders → addresses → saved items. Keep restricted and expired-session states explicit rather than showing empty account data.

## Required implementation

Verified session, tenant-scoped account data, order access, address book and saved-item persistence. Sign-out is a real action, not a decorative link. The adapter owns authorisation, session expiry and cross-tenant isolation.

Build the reusable project components first, then compose this page from them. Preserve each component's state and keyboard contract and load its dependency closure. Use the platform's native account, routing and editor mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, sidebar and grid primitives, selecting the client's theme and density before adding page-specific CSS. The account navigation becomes a horizontal scroll region on narrow views. Long names, translated addresses and missing avatars must remain readable.

## Acceptance

Verify signed-out, restricted, empty-order, empty-address and expired-session states. Check sign-out, focus order, keyboard operation and safe return to the same task after sign-in.

Also verify 320px, 200% text, both modes, screen-reader structure and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Sidebar layout](../../layouts/sidebar/Sidebar%20Layout%20-%20Layout.md)
- [Card](../../components/content/card/Card%20-%20Component.md)
- [Button](../../components/actions/button/Button%20-%20Component.md)
- [Badge](../../components/content/badge/Badge%20-%20Component.md)
- [Empty state](../../components/feedback/empty-state/Empty%20State%20-%20Component.md)
- [Link](../../components/actions/link/Link%20-%20Component.md)

Figma: pending native capture after the next library import.
