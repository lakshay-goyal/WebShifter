---
id: radio
title: Radio group
type: component
status: reference
version: 0.5.0
tags: [design-system, forms]
---
# Radio group

Select exactly one option from a visible set.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/radio-reference.html) · [CSS](reference/radio.css) · [Metadata](radio.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a short, visible set of mutually exclusive options — shipping speed, payment method, gift wrap, a plan.

**Avoid:** independent choices (use checkbox), long lists that need paging (use `select`) and "none of these" escapes you cannot show as an explicit option.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Two to five short options | `plain` (default) | Card, Invoice |
| Tinted rows in a drawer or card | `soft` | Payment method |
| Shipping or payment cards with ETA and price | `tile` | Standard delivery — Free, Express — USD 12.00 |
| Full set with one unavailable option | `tile` + `data-state="sold-out"` | Express — Not available for this address |
| A required group with no choice yet | `fieldset` + `data-state="error"` | Choose a delivery speed |

Sizes are `sm` and `md` (default); `small` and `medium` remain accepted aliases. The size axis comes from the shared `.ss-choice` wrapper (see checkbox), so radio, checkbox and variant-picker all scale together.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-choice` | The shared wrapper from `checkbox`; the whole row selects the radio. |
| `data-variant` / `ss-choice--*` | `plain` (default), `soft`, `tile`. |
| `data-size` / `ss-choice--*` | `md` (default) or `sm`; `small` and `medium` are accepted aliases. |
| `name` | Shared by every radio in one group and unique between groups. |
| `value` / `checked` | The submitted value; set one default only when it is genuinely valid. |
| `legend` | Required group question inside `fieldset.ss-field`. |
| `.ss-choice-label` / `.ss-choice-note` | Title and secondary line (ETA, availability). |
| `.ss-choice-price` | Price or "Free" at the inline end of a tile; always the full amount, never a placeholder. |
| `disabled` + `data-state="sold-out"` | Keeps the option visible and explains why it cannot be picked. |

## Variants, states and behavior

Plain renders a round control with a filled dot when selected. Soft adds a tinted padded row; tile
adds a border plus room for a note and a price. Selected tiles take the action border and the accent
surface, so the chosen option is visible from across the checkout column. A sold-out tile keeps the
option visible on a muted surface without a hover lift, and its label, note and price all read muted.

The selected colour is the hook `--ss-choice-accent` (defaults to `--ss-color-action`), and the selected
surface is `--ss-choice-surface-selected`; both are inherited from the shared wrapper and can be
overridden per group or per theme. Sizes, padding and gap are the same documented `--ss-choice-*`
variables listed in checkbox.

Arrow keys move through a same-name group and select as they go; Space selects the focused option.
The reference shows all three appearances, sizes, selected and unselected, a sold-out option and an
invalid required group. A missing choice is marked on the group (`aria-invalid` on the fieldset) with
an error message describing the group, not repeated on every radio.

## Accessibility

Use `fieldset`/`legend` for every group and a label on every input. Never replace native radios with
click-only elements: the group keyboard model depends on the real input. Keep price and ETA inside the
label text, not in a nested link — a link inside a label cannot be operated reliably. Disabled options
stay in the DOM and explain their condition; the error message is linked with `aria-describedby`.
Checkout groups keep `md` and the inherited 1rem label text so mobile browsers do not zoom; every row
grows to a 44px target on coarse pointers.

## Responsive and content rules

Stack options in one column at every width; a two-column tile grid is acceptable only when both cards
keep their price visible at 320px. Keep the price line short and let the note wrap. Do not hide an
unavailable option entirely — its absence is a different message from "not available for this
address". Prices and ETAs come from the checkout session, never from the sample copy.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-choice-size` | `1.25rem` (`sm`: `1rem`) | Size of the radio control. |
| `--ss-choice-radius` | `--ss-radius-small` | Soft and tile wrapper radius. |
| `--ss-choice-background` | `--ss-color-surface` | Unselected control fill. |
| `--ss-choice-accent` | `--ss-color-action` | Selected dot, ring and the selected tile border. |
| `--ss-choice-surface` | soft `--ss-color-surface-subtle`, tile `--ss-color-surface` | Soft and tile surface. |
| `--ss-choice-surface-selected` | `--ss-color-accent-subtle` | Selected soft and tile surface. |
| `--ss-choice-gap` | `--ss-component-checkbox-gap` | Space between the control, label and price. |
| `--ss-choice-padding-block` / `--ss-choice-padding-inline` | soft `--ss-space-3`, tile `--ss-space-4` | Soft and tile padding. |
| `--ss-choice-note-color` | `--ss-color-text-muted` | ETA and availability lines. |

## Dependencies and adoption

`checkbox` supplies the shared `.ss-choice` wrapper, variants, sizes, notes and all states; `field`
supplies the fieldset, label and error layout. No JavaScript. The platform adapter owns availability
per address, price recalculation, the selected value and the order in which delivery promises are
shown.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-994)
