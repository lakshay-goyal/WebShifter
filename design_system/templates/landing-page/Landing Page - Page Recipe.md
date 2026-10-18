---
id: landing-page
type: template
status: reference
version: 0.3.0
---
# Landing page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/landing-page-reference.html)

## Outline

Offer → benefits → relevant detail → clear next action. Use real proof only when supplied.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Real destination links, approved brand content and imagery.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

Check that the offer and action are understandable without imagery, and all destinations exist.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Hero section](../../patterns/marketing/hero/Hero%20Section%20-%20Pattern.md)
- [Feature grid](../../patterns/marketing/feature-grid/Feature%20Grid%20-%20Pattern.md)
- [Site footer](../../patterns/marketing/site-footer/Site%20Footer%20-%20Pattern.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=6-598)
