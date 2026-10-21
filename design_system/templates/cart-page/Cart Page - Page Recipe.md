---
id: cart-page
type: template
status: reference
version: 0.5.0
---
# Cart page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/cart-page-reference.html)

## Outline

Cart lines → discount/tax/shipping context → authoritative totals → checkout destination.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Real line identifiers, updates/removals, discounts and native checkout route.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

The sample shows both filled and empty references for comparison; production renders only the state matching the actual cart.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Cart item](../../components/commerce/cart-item/Cart%20Item%20-%20Component.md)
- [Cart summary](../../patterns/commerce/cart-summary/Cart%20Summary%20-%20Pattern.md)
- [Product card](../../components/commerce/product-card/Product%20Card%20-%20Component.md)
- [Button](../../components/actions/button/Button%20-%20Component.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=6-1862)
