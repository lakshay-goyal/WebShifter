---
id: radio
title: Radio group
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Radio group

Select exactly one option from a visible set.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/radio-reference.html) · [CSS](reference/radio.css) · [Metadata](radio.component.json)

## Choose this component

**Use:** Plans, delivery methods and short variant lists.

**Avoid:** Independent choices or very long lists.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| name | Shared across one group, unique between groups. |
| value / checked | One default only when genuinely valid. |
| legend | Required group question. |

## Variants, states and behavior

Unselected, selected, focused, disabled. Include an explicit “None” choice when clearing is allowed.

Native arrows move through the same-name group; Space selects. Do not replace native behavior with click-only divs.

## Accessibility

Use fieldset/legend and a label on every input.

## Responsive and content rules

Stack choices on mobile. Put prices and secondary details in the label without nesting links.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `spacing` | `--ss-space-3` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`checkbox`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
