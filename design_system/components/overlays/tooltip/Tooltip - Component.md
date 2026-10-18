---
id: tooltip
title: Tooltip
type: component
status: reference
version: 0.2.0
tags: [design-system, overlays]
---
# Tooltip

Offer brief supplemental text for an already named control.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/tooltip-reference.html) · [CSS](reference/tooltip.css) · [Metadata](tooltip.component.json)

## Choose this component

**Use:** A short explanation that is also available elsewhere.

**Avoid:** Essential instructions, interactive links or an unnamed icon action.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| trigger | Already has an accessible name. |
| description | Short plain text linked with aria-describedby. |

## Variants, states and behavior

Hidden, pointer-visible, focus-visible and dismissed. Escape dismisses until hover/focus exits.

Reference shows on hover or focus, permits pointer movement over the tooltip, and closes on Escape. Touch users should still understand the control without it.

## Accessibility

Tooltip is noninteractive with role=tooltip. Keep focus on the trigger; use a popover/dialog for interactive content.

## Responsive and content rules

Text wraps in a bounded inline-start anchored panel. Production placement must avoid clipping near viewport edges.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-tooltip-width` | `18rem` |
| `background / border` | `--ss-color-surface / --ss-color-border` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [tooltip.js](reference/tooltip.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI tooltip pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/). Agency styling and composition are local decisions.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1920)
