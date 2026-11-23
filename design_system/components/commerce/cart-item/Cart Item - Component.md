---
id: cart-item
title: Cart item
type: component
status: reference
version: 0.5.0
tags: [design-system, commerce]
---
# Cart item

Describe one uniquely identifiable cart line and its available actions.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/cart-item-reference.html) · [CSS](reference/cart-item.css) · [Metadata](cart-item.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** cart pages, cart drawers, cart popups, checkout recaps, saved-for-later lists.

**Avoid:** identifying a line only by product ID when variants or properties differ; hiding the remove action when a line is unavailable; showing a quantity the server has not confirmed.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Cart page or order review with a separator | `row` (default) | Qty 1 · Remove |
| Cart drawer and mini-bag line | `compact` | Size: M · Colour: Black |
| Cart lines shown as separate cards | `panel` | Order review recap |
| Cart popup line: thumbnail, title, variant, qty × price | `mini` | Qty 2 × USD 32.00 |
| Line that can no longer be bought | `data-state="unavailable"` | No longer available — remove it to continue |
| Mutation in flight | `aria-busy="true"` | Qty 2 · waiting for the server |
| Mutation rejected | `data-state="failed"` | We couldn’t update this line |
| Line leaving the cart with undo | `data-state="removed"` | Removed from your cart |

`data-variant` values are also available as classes (`ss-cart-item--row`, `--compact`, `--panel`, `--mini`). Every line composes with the same slot contract, so a line can move between a page, a drawer and a popup without re-authoring.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| line key | Stable platform cart-line identifier; every action targets it, not the product. |
| `.ss-cart-item-media` | Square media (`--ss-cart-image-size`, default 6rem); decorative `alt=""` because the title link names the product. |
| `.ss-cart-item-title` | Product title as the single linked name of the line; the `mini` variant clamps it to two lines. |
| `.ss-cart-item-variant` | Free-form configuration line, for example “Size: M · Colour: Black”. |
| `.ss-cart-item-options` | Structured option pairs as a `<dl>` (`dt` name, `dd` value) for platforms that return options as data. |
| `.ss-cart-item-quantity` | Quantity text; put the number itself in `.ss-cart-item-quantity-value` so the value stays bold and tabular. |
| `.ss-cart-item-price` | A `price` component (`ss-price--compact`) with the server-confirmed amount — unit price in `mini`, line total elsewhere. |
| `.ss-cart-item-delivery` | Optional delivery meta line, using delivery-promise copy such as “Arrives Tue 27 Oct”. |
| `.ss-cart-item-note` | Danger-toned line such as “No longer available — remove it to continue to checkout.” |
| `.ss-cart-item-actions` | Column holding the quantity display, save action and remove control. |
| `.ss-cart-item-save` | “Save for later” text action; the adapter moves the line to the saved list. |
| `.ss-cart-item-remove` | Local icon button (not the shared icon-button partition) with an `aria-label` naming the product. |
| `.ss-cart-list` | `<ul>` wrapper for a line group; keeps list semantics in drawers and popups. |
| `data-variant` / `ss-cart-item--*` | `row`, `compact`, `panel` or `mini`. |
| `data-state` / `ss-cart-item--*` | `default`, `updating`, `failed`, `unavailable` or `removed`. |
| `aria-busy="true"` | Quantity mutation in flight; the line stays readable and the adapter prevents a second mutation. |

## Variants, states and behavior

All four variants are one CSS grid: `media | details | actions`, with `minmax(0,1fr)` on the details column so long titles and prices wrap instead of scrolling. `compact` and `mini` shrink the media to 3.5rem, tighten padding and drop the separator; `mini` is the cart-popup line and also clamps the title to two lines and carries “qty × unit price” above the line total. `panel` becomes a raised card with a border and subtle shadow. Variant and state rules only set paint variables (`--ss-cart-item-background`, `--ss-cart-item-border-color`, `--ss-cart-image-size`, …) that the base grid and slot rules read, so a project can re-skin a line without touching the layout.

The reference is read-only: it does not mutate a cart. `updating` (`aria-busy="true"`) keeps the value on screen and mutes the media while the adapter waits for the authoritative cart — debounce 300–500 ms, lock the controls, then reconcile the whole returned cart (price, options, totals, availability). `failed` tints the line, keeps the last good values and expects the adapter to state the error; never leave a rejected mutation unannounced. `unavailable` mutes the media and title, keeps the `price` component in its unavailable state, shows a danger note and keeps remove visible and named; quantity increase is locked while checkout links to the line. `removed` is the adapter's transitional state while the undo toast runs — the title strikes through, the media mutes and the adapter removes the node once the window closes, announcing the new totals.

Quantity display uses the price and quantity-selector conventions: a confirmable value, tabular numerals, explicit units, and no “Update cart” button — the line updates itself. A real cart can replace the quantity text with the quantity-selector adapter (sizes `sm`–`md`, variant `inline` inside the line), which carries its own script and clamps to the server-confirmed `min`/`max`. When stock is below the requested quantity show “Only X available” in `.ss-cart-item-note` instead of silently changing the number.

## Accessibility

The title link is the accessible name of the line, so the media is decorative. The remove action is a real button with an `aria-label` including the product name; keep one per line and keyed to the cart line. Save-for-later is a real button as well. Quantity changes are announced politely on the cart totals region, not by moving focus. Keep focus sensible after removal (next line or the cart heading) and keep at least a 44×44px remove target on coarse pointers. Busy and failed states must not rely on colour alone: pair them with text.

## Responsive and content rules

The row survives 320px because the details column can shrink (`minmax(0,1fr)` plus `overflow-wrap:anywhere`); below 26rem the actions column moves under the details. Show the configuration line whenever a product has options; never reduce a line to bare “Product 1”. Keep the unit price and the line total distinguishable in `mini` (the reference shows “Qty 2 × USD 32.00” plus USD 64.00). Sample prices and quantities on the reference page are illustrative only, and the sample total repeats the documented sample amount so it never looks like a live price.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-cart-image-size` | `6rem` | Square media size; `compact` and `mini` set 3.5rem. |
| `--ss-cart-item-gap` | `--ss-component-cart-item-gap` | Gap between media, details and actions. |
| `--ss-cart-item-padding-block` | `--ss-component-cart-item-padding-block` | Vertical padding of a line. |
| `--ss-cart-item-radius` | `--ss-radius-control` | Media corner radius. |
| `--ss-cart-item-border-color` | `--ss-color-border` | Separator/border color; states override it. |
| `--ss-cart-item-background` | `transparent` | Line fill; `panel` uses `--ss-color-surface`, `failed` tints danger. |
| `--ss-cart-item-panel-radius` | `--ss-radius-card` | Corner radius of `panel` lines. |
| `--ss-cart-item-shadow` | `--ss-shadow-subtle` | Elevation of `panel` lines. |
| `--ss-cart-item-title-size` | `--ss-type-body` | Title size; `mini` sets `--ss-type-small`. |
| `--ss-cart-item-meta-color` | `--ss-color-text-muted` | Colour of variant, quantity and option meta. |
| `--ss-cart-item-note-color` | `--ss-color-danger` | Colour of the note line. |
| `--ss-cart-item-action-color` | `--ss-color-action` | Save-for-later text colour. |
| `--ss-cart-item-remove-color` | `--ss-color-text-muted` | Quiet remove glyph; hover switches to the danger tone. |

## Dependencies and adoption

`price`. The platform adapter owns the cart line key, quantities, totals, availability, debounce and the mutation that reconciles the whole returned cart. Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Platform adapters are separate from this canonical HTML.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2112)
