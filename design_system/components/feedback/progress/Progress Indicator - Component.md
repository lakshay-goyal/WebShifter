---
id: progress
title: Progress indicator
type: component
status: reference
version: 0.1.0
tags: [design-system, feedback]
---
# Progress indicator

Show measurable task progress or an explicitly unknown duration.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/progress-reference.html) · [CSS](reference/progress.css) · [Metadata](progress.component.json)

## Choose this component

**Use:** Imports, uploads and processing.

**Avoid:** Artificial progress that implies server completion.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| value / max | Real progress when available. |
| label | Task name and visible count. |

## Variants, states and behavior

Determinate includes value; indeterminate omits it. Complete and failed outcomes use separate messages.

Application updates real values. Throttle announcements so each percentage change is not spoken.

## Accessibility

Use native progress with a label. Keep meaningful counts visible outside the element.

## Responsive and content rules

Progress expands with available width; labels wrap.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `--ss-progress-height` | `0.75rem` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
