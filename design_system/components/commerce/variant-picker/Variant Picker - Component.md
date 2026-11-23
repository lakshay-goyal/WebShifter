---
id: variant-picker
title: Variant picker
type: component
status: reference
version: 0.5.0
tags: [design-system, commerce]
---
# Variant picker

Select a product option using explicit available values.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/variant-picker-reference.html) · [CSS](reference/variant-picker.css) · [Metadata](variant-picker.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** size, colour, finish and configuration choices where a complete combination resolves to a sellable variant.

**Avoid:** pretending every combination is available; offering a swatch without its colour name; making sold-out options look selectable; a chip row with ten or more values.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Size, length or option row | `chips` (default) | S · M · L |
| Colour with a visible name | `swatches` | Black · Clay · Forest |
| Colour options shown as small product images | `image-swatches` | Mortar · Forest |
| Option with price delta and stock note | `tiles` | Gift wrap +USD 4.00 |
| Size list with 10+ options, or tight space | `dropdown` (native `<select>`) | S · M · L · XL … 8XL |
| Option unavailable | `disabled` radio + visible “Sold out” | Sold out |
| Near-sellout inventory | `tiles` with a real stock note | Only 2 left |
| Combination not available | adapter disables the option and updates `.ss-variant-note` | Not available in this colour |

Sizes are `sm` and `md` (default). Every variant keeps the native radio-group pattern — `<input type="radio" value="…">` inside a `<fieldset>` with a `<legend>` — so existing purchase-panel markup keeps working; only the `dropdown` variant replaces the radio row with one labelled native select.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `<fieldset>` + `<legend>` | One group per option; the legend names the option (“Size”, “Colour”). |
| `.ss-variants` | Root class; keep it on the fieldset. |
| `.ss-variant-options` | Wrapping row of options inside the fieldset. |
| `data-variant` / `ss-variants--*` | `chips`, `swatches`, `image-swatches`, `tiles` or `dropdown`; default is chips. |
| `data-size` / `ss-variants--sm` | `sm` tightens option height and padding; coarse pointers grow every option back to 44px. |
| `.ss-choice` | The label that wraps the radio and its visible content. |
| `<input type="radio">` | Visually hidden but focusable; the native group supplies arrow-key behavior. |
| `.ss-variant-label` | Visible option name; never dropped for a swatch-only control. |
| `.ss-variant-swatch` | Colour circle; set `--ss-variant-swatch-color` inline from product data. |
| `.ss-variant-image` | Small product image for `image-swatches`; decorative `<img alt="">` because the name carries the label. |
| `.ss-variant-stock` | Stock or ETA note; “Sold out” stays visible text. |
| `.ss-variant-price` | Price delta for tiles. |
| `.ss-variant-note` | Group-level adapter note, for example “Not available in this combination”. |
| `.ss-variant-select` | Native `<select>` used by the dropdown variant; needs its own `aria-label` or `<label for>`. |

## Variants, states and behavior

Chips are the default: a compact bordered label for size rows. Swatches add a colour circle and a pill frame while keeping the visible colour name; the default circle is 40px in the swatch variants, matching the documented 40–48px storefront target for colour options. Image swatches replace the circle with a small product image (2.5rem) while the visible name stays the accessible label. Tiles become radio cards with a name, price delta and stock note, and stretch to a 14rem basis so two fit on a wide row and one on a narrow screen. The dropdown variant is a single native select for lists of ten or more values or tight panels: no script, native keyboard behavior, sold-out values stay listed and `disabled`.

Selection, hover, focus and sold-out states are CSS-only. `:has(input:checked)` paints the selected label with the action border, the accent fill and an inset ring, so selection is not colour-only; swatch and image-swatch variants add a ring around the circle or thumbnail. `:has(input:disabled)` mutes the label, strikes the name and price, and the visible stock note explains why; disabling the whole `fieldset` gives the same treatment to every option. The reference shows every state plus a hidden-input focus example; no JavaScript is involved.

The adapter owns the combination matrix: it disables options that cannot combine with the current selection, and it puts the reason in `.ss-variant-note` — “Not available in this colour” — rather than inventing stock. The reference only shows a sold-out option, never a fabricated combination. Selecting a radio is not a purchase; resolving the variant updates media, price and the buy button atomically, and stale responses must not overwrite a newer selection.

## Accessibility

Each group is a real `fieldset` with a `legend`. The radios are visually hidden with a 1px, opacity-0 box rather than `display:none`, so they remain focusable; Tab reaches the group and arrow keys move the selection. The focus ring is drawn on the label with `:has(input:focus-visible)` and uses the shared focus tokens. Sold-out radios are disabled and leave the keyboard order; the visible “Sold out” text is what explains the gap, and the adapter should also keep the availability reason available to screen readers. The dropdown carries its own label because a legend labels the group, not the select. Keep swatch targets 40–48px — never shrink the tappable label below its content.

## Responsive and content rules

Options wrap; long labels and price deltas wrap rather than truncate. Tiles use `minmax(0,1fr)` so a long price cannot force horizontal scroll at 320px. Do not indicate availability with opacity alone, and do not hide the colour name in a tooltip. Keep each option's hit area at least 2.5rem tall, 2.75rem on coarse pointers. Prefer the dropdown once a size list reaches ten values, and keep the option order identical between chips and dropdown so muscle memory carries over.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-variant-radius` | `--ss-radius-control` | Chip, tile and select corner radius. |
| `--ss-variant-gap` | `--ss-component-variant-picker-gap` | Space between options; `sm` uses `--ss-variant-sm-gap`. |
| `--ss-variant-selected-border` | `--ss-color-action` | Selected border, inset ring and swatch ring. |
| `--ss-variant-swatch-size` | `1.5rem` (2.5rem in swatch variants) | Diameter of the colour circle; keep 40–48px on storefronts. |
| `--ss-variant-swatch-target-size` | `2.5rem` | Swatch-variant default when `--ss-variant-swatch-size` is not set. |
| `--ss-variant-swatch-color` | `--ss-color-surface-subtle` | Per-option colour value, set inline from product data. |
| `--ss-variant-image-size` | `2.5rem` | Thumbnail square in `image-swatches`. |
| `--ss-variant-image-radius` | `--ss-radius-small` | Thumbnail corner radius. |
| `--ss-variant-note-color` | `--ss-color-warning` | Colour of the group-level availability note. |
| `--ss-variant-select-max` | `24rem` | Maximum inline size of the dropdown select. |

## Dependencies and adoption

`radio` (which carries the shared choice, checkbox and field primitives). The radiogroup supplies selection and keyboard behavior; the platform adapter owns option availability, the resolved variant ID, URL/price/media updates and atomic reconciliation of stale responses. Sample colour values and stock notes are illustrative. Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2004)
