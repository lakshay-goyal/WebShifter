---
id: tooltip
title: Tooltip
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [tooltip.js](reference/tooltip.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI tooltip pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/). Agency styling and composition are local decisions.
