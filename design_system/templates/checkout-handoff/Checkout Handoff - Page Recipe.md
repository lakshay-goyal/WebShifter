---
id: checkout-handoff
type: template
status: reference
version: 0.5.0
---
# Checkout handoff

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/checkout-handoff-reference.html)

## Outline

Review heading → checkout boundary notice → contact, delivery and payment context → order summary → continue to platform checkout. The page prepares a confident handoff; it does not imitate payment.

## Required implementation

An authoritative cart, real checkout destination or platform checkout trigger, and honest totals. The platform owns address entry, delivery methods, payment collection, tax, order creation and confirmation. Do not render card fields, invented fees or a fake "Pay" action in a client theme.

Build the reusable project components first, then compose this page from them. Preserve each component's state and keyboard contract and load its dependency closure. Use the platform's native checkout and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, grid and stack primitives, selecting the client's theme and density before adding page-specific CSS. Stack the summary after the review content on narrow views. Keep long addresses, translated labels and multi-currency totals readable.

## Acceptance

Verify the handoff destination, cart preservation, estimate labelling, unavailable checkout, expired session, network failure and return from the platform checkout. Never show success before the platform confirms payment.

Also verify 320px, 200% text, keyboard operation, both modes and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Cart summary](../../patterns/commerce/cart-summary/Cart%20Summary%20-%20Pattern.md)
- [Alert](../../components/feedback/alert/Alert%20-%20Component.md)
- [Card](../../components/content/card/Card%20-%20Component.md)
- [Structured list](../../components/content/list/Structured%20List%20-%20Component.md)
- [Button](../../components/actions/button/Button%20-%20Component.md)

Figma: pending native capture after the next library import.
