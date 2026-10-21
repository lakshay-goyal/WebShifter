---
id: product-page
type: template
status: reference
version: 0.5.0
---
# Product detail page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/product-page-reference.html)

## Outline

Breadcrumbs → product identity/media → purchase task → supporting details.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Real product/variant mapping, price/stock updates, cart mutation, media and status.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

Verify sold-out variants, stale requests, quantity limits, cart success/error and keyboard purchase flow.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Breadcrumbs](../../components/navigation/breadcrumbs/Breadcrumbs%20-%20Component.md)
- [Product media gallery](../../patterns/commerce/media-gallery/Product%20Media%20Gallery%20-%20Pattern.md)
- [Product purchase panel](../../patterns/commerce/purchase-panel/Product%20Purchase%20Panel%20-%20Pattern.md)
- [Product card](../../components/commerce/product-card/Product%20Card%20-%20Component.md)
- [Rating summary](../../components/commerce/rating/Rating%20Summary%20-%20Component.md)
- [Delivery promise](../../components/commerce/delivery-promise/Delivery%20Promise%20-%20Component.md)
- [Accordion](../../components/content/accordion/Accordion%20-%20Component.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=8-1836)
