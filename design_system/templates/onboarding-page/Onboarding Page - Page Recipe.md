---
id: onboarding-page
type: template
status: reference
version: 0.2.0
---
# Onboarding page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/onboarding-page-reference.html)

## Outline

Task introduction → progress → current fields → review and confirmation.

The preview combines existing references to show hierarchy and spacing. Its wrapper supplies an h1; set the final page’s heading levels and landmarks deliberately. Replace illustrative data, fragment links and generic copy before production.

## Required implementation

Persisted step state, authorized records, validated transitions and resumable progress.

Build the reusable project components first, then compose this page from them. Preserve each component’s state/keyboard contract and load its dependency closure. Use the actual platform’s native data, editor and routing mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client’s theme and density before adding page-specific CSS. Keep meaningful DOM order when columns wrap. Long titles, translated labels and missing media must remain readable. Named composition variants are appropriate when content priority changes.

## Acceptance

Reference validates one local step only; verify actual previous/next navigation without data loss and final server confirmation.

Also verify mobile layout, keyboard/focus, actual error recovery, mode contrast and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Step indicator](../../components/navigation/stepper/Step%20Indicator%20-%20Component.md)
- [Form validation](../../patterns/forms/form-validation/Form%20Validation%20-%20Pattern.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=7-1964)
