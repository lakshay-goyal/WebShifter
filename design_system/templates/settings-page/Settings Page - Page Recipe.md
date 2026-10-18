---
id: settings-page
type: template
status: reference
version: 0.4.0
---
# Settings page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/settings-page-reference.html)

## Outline

Section navigation → field groups → persistence status → save/recovery.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Real preference persistence, server validation, dirty state and safe navigation away.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

The switch is a local reference; production must persist instant changes or use checkbox semantics in a save-based form.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Switch](../../components/forms/switch/Switch%20-%20Component.md)
- [Form validation](../../patterns/forms/form-validation/Form%20Validation%20-%20Pattern.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=7-1754)
