---
id: order-confirmation-page
type: template
status: reference
version: 0.5.0
---
# Order confirmation page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/order-confirmation-page-reference.html)

## Outline

Confirmed state → order progress → items → delivery → authoritative totals → next step. The page confirms an order; it is not a second checkout or a payment form.

## Required implementation

A real order record from the platform, confirmed status, line items, delivery address, paid total, currency and the next supported action. Tracking appears only after the carrier confirms it. Keep the page reachable from the account and the confirmation email.

Build the reusable project components first, then compose this page from them. Preserve each component's state and keyboard contract and load its dependency closure. Use the platform's native order, payment and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, grid and stack primitives, selecting the client's theme and density before adding page-specific CSS. Stack the summary after the items on narrow views. Keep long order numbers, translated addresses and multi-currency totals readable.

## Acceptance

Verify confirmed, pending, delayed and partially shipped orders; missing tracking; long item names; and a signed-in versus guest lookup route. Amounts must match the platform order, not a recomputed preview.

Also verify 320px, 200% text, keyboard operation, both modes, screen-reader announcements and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Step indicator](../../components/navigation/stepper/Step%20Indicator%20-%20Component.md)
- [Cart item](../../components/commerce/cart-item/Cart%20Item%20-%20Component.md)
- [Price](../../components/commerce/price/Price%20-%20Component.md)
- [Card](../../components/content/card/Card%20-%20Component.md)
- [Badge](../../components/content/badge/Badge%20-%20Component.md)
- [Cart summary](../../patterns/commerce/cart-summary/Cart%20Summary%20-%20Pattern.md)
- [Button](../../components/actions/button/Button%20-%20Component.md)

Figma: pending native capture after the next library import.
