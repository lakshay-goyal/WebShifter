---
id: range
title: Range slider
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Range slider

Choose an approximate bounded numeric value.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/range-reference.html) · [CSS](reference/range.css) · [Metadata](range.component.json)

## Choose this component

**Use:** Noncritical preferences such as preview scale.

**Avoid:** Exact prices or values without a numeric alternative.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| min / max / step | Required valid range. |
| value | Current value in range. |
| output | Visible value with unit. |

## Variants, states and behavior

Default, focused and disabled. Reference updates the output on input.

Native arrow/Home/End interaction. A precise number field is required when exact entry matters.

## Accessibility

Label the range and expose units in nearby text. Use aria-valuetext when raw numbers are not meaningful.

## Responsive and content rules

Use full available width and visible endpoints. Keep output from shifting layout.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `width` | `100%` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [range.js](reference/range.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.
