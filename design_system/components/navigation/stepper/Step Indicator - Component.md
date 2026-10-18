---
id: stepper
title: Step indicator
type: component
status: reference
version: 0.2.0
tags: [design-system, navigation]
---
# Step indicator

Show location and completion within a multistep task.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/stepper-reference.html) · [CSS](reference/stepper.css) · [Metadata](stepper.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Onboarding and checkout-like forms in controllable surfaces.

**Avoid:** Pretending that future locked steps are available.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| steps | Ordered labels with known status. |
| current | Exactly one aria-current=step. |
| completed | Links only when back navigation preserves values. |

## Variants, states and behavior

Completed, current and upcoming; errors are named near the affected step.

The application owns transition validation and state persistence. Reference is a status list, not a scripted wizard.

## Accessibility

Use an ordered list with visible status words. Do not rely only on numbered circles or colors.

## Responsive and content rules

Stack vertically on narrow screens; labels stay visible.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `gap` | `--ss-space-4` |
| `current emphasis` | `--ss-color-action` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1328)
