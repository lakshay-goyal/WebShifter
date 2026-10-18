---
id: content-page
type: template
status: reference
version: 0.3.0
---
# Editorial content page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/content-page-reference.html)

## Outline

Page title and introduction → readable prose/media → supporting structured details.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

CMS fields, approved imagery, author/date metadata where real, stable heading hierarchy and accessible links.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

Check long prose, captions, missing media, article language and printed reading order.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Responsive image](../../components/content/image/Responsive%20Image%20-%20Component.md)
- [Structured list](../../components/content/list/Structured%20List%20-%20Component.md)
- [Accordion](../../components/content/accordion/Accordion%20-%20Component.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=7-1834)
