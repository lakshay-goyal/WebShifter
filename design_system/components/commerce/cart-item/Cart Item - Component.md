---
id: cart-item
title: Cart item
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Cart item

Describe one uniquely identifiable cart line and its available actions.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/cart-item-reference.html) · [CSS](reference/cart-item.css) · [Metadata](cart-item.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** cart pages, cart drawers, checkout recaps, saved-for-later lists.

**Avoid:** identifying a line only by product ID when variants or properties differ; hiding the remove action when a line is unavailable.

| Need | Variant |
| --- | --- |
| Cart page or order review with a separator | `row` (default) |
| Cart drawer and mini-bag | `compact` |
| Cart lines shown as separate cards | `panel` |
| Line that can no longer be bought | `data-state="unavailable"` |
| Quantity editing inside the line | `compact` + the quantity-selector adapter |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| line key | Stable platform cart-line identifier; every action targets it, not the product. |
| `.ss-cart-item-media` | Square media (`--ss-cart-image-size`, default 6rem); decorative `alt=""` because the title link names the product. |
| `.ss-cart-item-title` | Product title as the single linked name of the line. |
| `.ss-cart-item-variant` | Configuration line, for example “Size: M · Colour: Black”. |
| `.ss-cart-item-price` | A `price` component (`ss-price--compact`) with the server-confirmed line total. |
| `.ss-cart-item-note` | Danger-toned line such as “No longer available — remove it to continue to checkout.” |
| `.ss-cart-item-actions` | Row holding the quantity text and the remove control. |
| `.ss-cart-item-remove` | Local icon button (not the shared icon-button partition) with an `aria-label` naming the product. |
| `data-variant` / `ss-cart-item--*` | `row`, `compact` or `panel`. |
| `data-state` / `ss-cart-item--*` | `default` or `unavailable`. |

## Variants, states and behavior

All three variants are one CSS grid: `media | details | actions`, with `minmax(0,1fr)` on the details column so long titles and prices wrap instead of scrolling. `compact` shrinks the media to 3.5rem, tightens padding and drops the separator; `panel` becomes a raised card with a border and subtle shadow.

The reference is read-only: it does not mutate a cart. The unavailable state mutes the media and title, keeps the price component in its own unavailable state, shows a danger note and keeps remove visible and named. The quantity appears as text in the sample; a real cart can replace it with the quantity-selector adapter, which carries its own script.

## Accessibility

The title link is the accessible name of the line, so the media is decorative. The remove action is a real button with an `aria-label` including the product name; keep one per line and keyed to the cart line. Keep focus sensible after removal (next line or the cart heading) and announce the returned cart totals politely. The remove control keeps the shared focus ring and a visible hover state.

## Responsive and content rules

The row survives 320px because the details column can shrink (`minmax(0,1fr)` plus `overflow-wrap:anywhere`). Show the configuration line whenever a product has options; never reduce a line to bare “Product 1”. Sample prices and quantities on the reference page are illustrative only.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-cart-image-size` | `6rem` | Square media size; `compact` sets `3.5rem`. |
| `--ss-cart-item-radius` | `--ss-radius-control` | Media corner radius. |
| `--ss-cart-item-remove-color` | `--ss-color-text-muted` | Quiet remove glyph; hover switches to the danger tone. |

## Dependencies and adoption

`price`. The platform adapter owns the cart line key, quantities, totals, availability and the mutation that reconciles the whole returned cart.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2112)
