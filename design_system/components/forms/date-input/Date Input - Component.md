---
id: date-input
title: Date input
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Date input

Collect a calendar date using native browser controls.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/date-input-reference.html) · [CSS](reference/date-input.css) · [Metadata](date-input.component.json)

## Choose this component

**Use:** Delivery dates, birthdays and date filters.

**Avoid:** Time instants or complex appointment scheduling.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| value | ISO yyyy-mm-dd for the control. |
| min / max | Valid date bounds, explained to users. |
| name | Stable field key. |

## Variants, states and behavior

Empty, populated, invalid, focused and disabled. Picker appearance varies by browser.

Keep date-only values distinct from UTC timestamps. Server validates availability and business rules.

## Accessibility

Use a label and format guidance when needed. Preserve browser keyboard and picker controls.

## Responsive and content rules

Confirm supported locale and browser behavior. Offer an accessible typed alternative when native support is insufficient.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `shape / typography` | `Shared input tokens` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`text-input`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
