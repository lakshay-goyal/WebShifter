---
id: list
title: Structured list
type: component
status: reference
version: 0.4.0
tags: [design-system, content]
---
# Structured list

Present related content in a readable sequence.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/list-reference.html) · [CSS](reference/list.css) · [Metadata](list.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product specifications, electronics spec panels, order summaries, delivery and returns detail, materials or care information inside cards, and benefit bullets beside a buy box.

**Avoid:** multidimensional comparison (use the table), long editorial copy that should be prose, or a selectable list (that is a different contract).

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Specification list where each row matters on its own | `divided` (default) | Material · Heavy cotton canvas |
| Dense spec table inside a panel, with a reading guide | `striped` | Storage · 128 GB |
| Order, account or summary rows in tight vertical space | `compact` | Total · USD 64.00 |
| Term-and-value rows inside a product or delivery card | `inline` | Dispatch · Within 2 business days |
| Two-column specification grid for hardware and appliances | `specs` | Display · 6.1 inch OLED |
| Confirmed facts presented as pairs | `check` | Free returns · within 30 days |
| Benefit bullets that are not key-value pairs | `ss-list-check` on a `ul` | Free returns within 30 days |
| A single policy link inside one value | inline link inside `dd` | Returns · Read the policy |

Every value in the "typical commerce copy" column is illustrative sample content. Delivery, return and
warranty wording must match the store's published policy before it is published.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-description-list--*` | `divided` (default), `striped`, `compact`, `inline`, `specs`, `check`. |
| root element | `<dl class="ss-description-list">`; each row is a `<div>` that keeps the `<dt>`/`<dd>` pairing valid. `ss-list` is accepted as an alias of the root and shares every hook. |
| term (`dt`) | Short label; holds a flexible 10rem base and keeps its weight. In `specs` it is the muted label column and in `check` it carries the CSS tick. |
| value (`dd`) | The content; holds a flexible 14rem base, wraps anywhere and allows inline links. |
| `ss-list-check` | Bullet list for benefits: `<ul class="ss-list-check">` with one `<li>` per benefit; the tick is a CSS pseudo-element, so no glyph asset is needed. |
| `--ss-list-gap` | Row gap and, in the divided rhythm, the padding below the separator. |

## Variants, states and behavior

The list is static. There is no hover, focus, active, disabled or busy styling, and rows must not be
made clickable — a link inside a value is a normal inline link whose hover and focus come from the
foundation. The rhythm rules only adjust spacing, separators, layout and background: `divided` keeps
a `--ss-list-border-color` rule under every row except the last; `striped` drops the gap and tints
odd rows; `compact` uses the small type size with a tighter gap; `inline` removes separators and
bottom padding so the list can sit inside a card; `specs` turns the list into a two-column grid with
`display:contents` rows, a muted label column and one rule per row, collapsing to a single column
below 30rem; and `check` keeps the pairs while drawing a success-toned tick before each term.

`ss-list-check` is the companion bullet list. It uses real `ul`/`li` markup, inherits the type size
from its context and draws the tick with two rotated borders, so nothing depends on an icon font or
an emoji. `--ss-list-check-color`, `--ss-list-check-tick-weight` and the tick size hooks retheme it.

The reference shows all six rhythms, the benefit bullet list, a long value that wraps, a value
containing a link, the `ss-list` alias and three commerce compositions (electronic specification
panel, order summary, product benefit block). Values such as "128 GB" or "USD 64.00" are
illustrative; the adapter supplies real product, order and policy data.

## Accessibility

Keep the native `dl`/`dt`/`dd` structure: it is what lets assistive technology announce a term and
its value as a pair. Do not rebuild the same layout from generic containers, and do not add listbox
or option roles — a selectable list is a different contract. `specs` uses `display:contents` on the
row wrapper, which is safe because the wrapper carries no role. Benefit bullets keep `ul`/`li`
semantics so the count and order are announced; the tick is decorative, and colour is never the only
signal because every row states its own meaning in text. Terms describe their value, so avoid
duplicating the same wording in both, and make link text say where it goes rather than "click here".

## Responsive and content rules

Each row is a wrapping flex line: the term holds roughly 10rem and the value grows, then the pair
stacks when the container is narrow. Long values wrap anywhere so nothing pushes past 320px. In
`specs` the label column keeps 6–10rem and the whole grid becomes one column below 30rem. Prefer
`compact` for order summaries inside a drawer, `specs` for hardware detail, `inline` inside product
cards and `ss-list-check` beside a buy box, and keep one rhythm per panel so scanning stays
predictable. Never present a missing price, stock level or policy value as an empty row: say that the
value is unavailable.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-list-gap` | `--ss-space-3` | Gap between rows and the row padding in the divided rhythm; striped sets 0, compact, inline and check set their own. |
| `--ss-list-row-gap` | `--ss-space-3` | Gap between the term and the value inside one row. |
| `--ss-list-border-color` | `--ss-color-border` | Separator colour of the divided and specs rhythms. |
| `--ss-list-stripe-background` | `--ss-color-surface-subtle` | Tint of the odd rows in `striped`. |
| `--ss-list-compact-gap` | `--ss-space-2` | Row gap in `compact`. |
| `--ss-list-term-weight` | `--ss-weight-strong` | Term weight. |
| `--ss-list-specs-label-inline-size` | `10rem` | Width of the `specs` label column (minimum 6rem). |
| `--ss-list-specs-padding` | `--ss-space-2` | Block padding of each `specs` cell. |
| `--ss-list-specs-label-color` | `--ss-color-text-muted` | Ink of the `specs` label column. |
| `--ss-list-check-gap` | `--ss-space-2` | Row gap of the `check` rhythm. |
| `--ss-list-check-color` | `--ss-color-success` | Tick colour. |
| `--ss-list-check-tick-width` / `-height` / `-weight` | `0.4rem` / `0.75rem` / `2px` | Tick geometry. |
| `--ss-list-check-tick-offset` | `0.25em` (`-.1em` inside a `dt`) | Vertical alignment of the tick against the first line. |
| `--ss-list-check-font-size` | `inherit` | Type size of the benefit bullet list. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
which product or order fields appear, unit formatting and localization, the destinations of any links
inside values, and the truth of every policy line. Missing values are stated, never omitted silently.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1824)
