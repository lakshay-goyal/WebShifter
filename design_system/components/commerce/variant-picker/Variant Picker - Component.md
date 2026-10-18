---
id: variant-picker
title: Variant picker
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Variant picker

Select a product option using explicit available values.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/variant-picker-reference.html) · [CSS](reference/variant-picker.css) · [Metadata](variant-picker.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Size, color and configuration choices.

**Avoid:** Pretending that option combinations always map to sellable variants.

## Anatomy and inputs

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

## Dependencies and adoption

`radio`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2004)
