---
id: stepper
title: Step indicator
type: component
status: reference
version: 0.1.0
tags: [design-system, navigation]
---
# Step indicator

Show location and completion within a multistep task.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/stepper-reference.html) · [CSS](reference/stepper.css) · [Metadata](stepper.component.json)

## Choose this component

**Use:** Onboarding and checkout-like forms in controllable surfaces.

**Avoid:** Pretending that future locked steps are available.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
