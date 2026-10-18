---
id: variant-picker
title: Variant picker
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Variant picker

Select a product option using explicit available values.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/variant-picker-reference.html) · [CSS](reference/variant-picker.css) · [Metadata](variant-picker.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** size, colour, finish and configuration choices where a complete combination resolves to a sellable variant.

**Avoid:** pretending every combination is available; offering a swatch without its colour name; making sold-out options look selectable.

| Need | Variant |
| --- | --- |
| Size, length or option row | `chips` (default) |
| Colour with a visible name | `swatches` |
| Option with price delta and stock note | `tiles` |
| Option unavailable | `disabled` radio + visible “Sold out” |
| Near-sellout inventory | `tiles` with a real stock note |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `<fieldset>` + `<legend>` | One group per option; the legend names the option (“Size”, “Colour”). |
| `.ss-variants` | Root class; keep it on the fieldset. |
| `.ss-variant-options` | Wrapping row of options inside the fieldset. |
| `data-variant` / `ss-variants--*` | `chips`, `swatches` or `tiles`; default is chips. |
| `.ss-choice` | The label that wraps the radio and its visible content. |
| `<input type="radio">` | Visually hidden but focusable; the native group supplies arrow-key behavior. |
| `.ss-variant-label` | Visible option name; never dropped for a swatch-only control. |
| `.ss-variant-stock` | Stock or ETA note; “Sold out” stays visible text. |
| `.ss-variant-price` | Price delta for tiles. |
| `.ss-variant-swatch` | Colour circle; set `--ss-variant-swatch-color` inline from product data. |

## Variants, states and behavior

Chips are the default: a compact bordered label for size rows. Swatches add a colour circle and a pill frame while keeping the visible colour name. Tiles become radio cards with a name, price delta and stock note, and stretch to a 14rem basis so two fit on a wide row and one on a narrow screen.

Selection, hover, focus and sold-out states are CSS-only. `:has(input:checked)` paints the selected label with the action border, the accent fill and an inset ring, so selection is not colour-only. `:has(input:disabled)` mutes the label, strikes the name and price, and the visible stock note explains why. The reference shows every state plus a hidden-input focus example; no JavaScript is involved.

## Accessibility

Each group is a real `fieldset` with a `legend`. The radios are visually hidden with a 1px, opacity-0 box rather than `display:none`, so they remain focusable; Tab reaches the group and arrow keys move the selection. The focus ring is drawn on the label with `:has(input:focus-visible)` and uses the shared focus tokens. Sold-out radios are disabled and leave the keyboard order; the visible “Sold out” text is what explains the gap, and the adapter should also keep the availability reason available to screen readers. Selecting a radio is not a purchase: the adapter resolves the variant, updates media, price and the buy button atomically.

## Responsive and content rules

Options wrap; long labels and price deltas wrap rather than truncate. Tiles use `minmax(0,1fr)` so a long price cannot force horizontal scroll at 320px. Do not indicate availability with opacity alone, and do not hide the colour name in a tooltip. Keep each option's hit area at least 2.5rem tall.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-variant-radius` | `--ss-radius-control` | Chip and tile corner radius. |
| `--ss-variant-swatch-size` | `1.5rem` | Diameter of the colour circle. |
| `--ss-variant-swatch-color` | `--ss-color-surface-subtle` | Per-option colour value, set inline from product data. |
| `--ss-variant-gap` | `--ss-component-variant-picker-gap` | Space between options. |
| `--ss-variant-selected-border` | `--ss-color-action` | Selected border and inset ring. |

## Dependencies and adoption

`radio` (which carries the shared choice, checkbox and field primitives). The radiogroup supplies selection and keyboard behavior; the platform adapter owns option availability, the resolved variant ID, URL/price/media updates and atomic reconciliation of stale responses. Sample colour values and stock notes are illustrative.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2004)
