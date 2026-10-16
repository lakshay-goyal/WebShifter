---
id: variant-picker
title: Variant picker
type: component
status: reference
version: 0.1.0
tags: [design-system, commerce]
---
# Variant picker

Select a product option using explicit available values.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/variant-picker-reference.html) · [CSS](reference/variant-picker.css) · [Metadata](variant-picker.component.json)

## Choose this component

**Use:** Size, color and configuration choices.

**Avoid:** Pretending that option combinations always map to sellable variants.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| options | Labels, values and availability from product data. |
| selected | Valid selection per option group. |
| variant ID | Resolved sellable platform record. |

## Variants, states and behavior

Unselected, selected, unavailable, resolving and invalid combination. Reference shows one radio group.

Adapter resolves complete combinations and updates URL, price, media, stock and purchase button atomically. Stale async responses must not overwrite later choices.

## Accessibility

Use fieldset and radio labels; visible color names remain even with swatches. Announce availability changes near the purchase controls.

## Responsive and content rules

Wrap option chips. Do not truncate size descriptions or indicate sold-out only through a faded color.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-variant-radius` | `--ss-radius-control` |
| `selected border` | `--ss-color-action` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`radio`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
