---
id: collection-page
type: template
status: reference
version: 0.5.0
---
# Collection page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/collection-page-reference.html)

## Outline

Title and description → filters/sort → result count → product grid → pagination.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Authoritative catalog query, URL state, money formatting, responsive media and query recovery.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

Verify filter/sort/page persistence, no results, query failures and browser back/forward.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Collection filters](../../patterns/commerce/collection-filters/Collection%20Filters%20-%20Pattern.md)
- [Product card](../../components/commerce/product-card/Product%20Card%20-%20Component.md)
- [Rating summary](../../components/commerce/rating/Rating%20Summary%20-%20Component.md)
- [Price](../../components/commerce/price/Price%20-%20Component.md)
- [Badge](../../components/content/badge/Badge%20-%20Component.md)
- [Pagination](../../components/navigation/pagination/Pagination%20-%20Component.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=6-1444)
