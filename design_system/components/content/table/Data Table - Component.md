---
id: table
title: Data table
type: component
status: reference
version: 0.4.0
tags: [design-system, content]
---
# Data table

Compare structured records by row and column.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/table-reference.html) · [CSS](reference/table.css) · [Metadata](table.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** orders, fulfillment, inventory, customers, payouts, refunds and specification comparisons — anything read across rows and down columns.

**Avoid:** page layout, small key-value descriptions (use the structured list), making whole rows clickable, or genuinely narrow screens where a card list is the honest reading.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Default reporting table with a visible header | `standard` (default) | Orders this week |
| Longer table where the eye must hold a row | `striped` | Inventory movements |
| Table inside a card, drawer or dialog that already has edges | `minimal` | Payouts |
| One record at a time on a phone, order history, mobile account pages | `cards` | Order history |
| Dense admin list | `data-size="sm"` | Low stock report |
| Money, counts or quantities | `ss-table-numeric` / `ss-table-num` cell | USD 64.00 |
| Long list that must keep its headings visible | `data-sticky` | Open orders, long list |
| Region with no matching records | `ss-table-empty` row | No orders are awaiting payment |

Every record in the "typical commerce copy" column is illustrative sample data.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-table--*` | `standard` (default), `striped`, `minimal`, `cards`; each remaps header fill, row hover, borders and layout. |
| `data-size` / `ss-table--sm` / `ss-table--md` | `md` (default, `--ss-space-3` cell padding) and `sm` (small type, `--ss-space-2`, relaxing to `--ss-space-3` on coarse pointers). |
| `data-sticky` | Sticks the heading row to the top of its scroll region with an opaque token background and `--ss-table-sticky-z`. |
| `data-label` | Per-cell label printed in `cards` mode. The text must match the column heading. |
| `ss-table-scroll` | Named, focusable scroll region: `role="region"`, `aria-label`, `tabindex="0"`. Required when the table can exceed the viewport width; bounds an intentional vertical scroll with `--ss-table-scroll-max-block-size`. |
| `caption` | Visible topic for the table, styled at the top left. |
| `th scope="col"` / `th scope="row"` | Column headings and the row identifier; in `cards` mode the row heading becomes the card title. |
| `ss-table-numeric` / `ss-table-num` | Numeric cell: aligned to the end with tabular numerals and no wrapping; both names are supported. |
| `ss-table-empty` | Full-width cell that explains why there are no rows. |

## Variants, states and behavior

Rows are static content with one interactive affordance: a hover fill that helps tracking. `striped`
tints even rows with the subtle surface and switches hover to the accent subtle fill so both are
distinguishable; `minimal` removes horizontal padding and row rules and leaves one rule under the
header; the compact size reduces type and padding together; `data-sticky` keeps the heading row
visible while a bounded region scrolls and always paints it with an opaque surface so rows cannot
show through.

`cards` mode is a different reading, not a CSS trick on the same layout: the table, rows and cells
become blocks, each row becomes a bordered card, the row heading becomes its title, and every
`data-label` cell prints its label above the value. Numeric cells align to the start there, and the
row hover is switched off because a card is not clickable. The heading row is visually clipped rather
than removed, so the column association stays in the accessibility tree. The component never switches
mode by itself — the adapter chooses `cards` for a narrow surface (or the storefront's own breakpoint
can swap the markup) so the presentation stays predictable.

Sortable columns, selection, pagination and row actions are separate controls: a sortable heading
needs its own button and `aria-sort`, and row actions must be explicit controls rather than a click
handler on the row. The reference shows all four variants, both sizes, numeric columns with a
negative amount, the sticky header, the empty state, a long wrapping cell and three commerce
compositions. Sample orders, customers, SKUs and totals are illustrative.

## Accessibility

Keep native table semantics: `caption`, `thead`, `tbody`, `th` with `scope`, and one `td` per cell —
do not rebuild rows from generic containers, and never add `role="table"` to a layout. Give the
scroll region a name and keep it focusable so keyboard users can read a table wider than 320px, and
never let a fixed column width push the page itself sideways. In `cards` mode the labels come from
`data-label`, so keep them identical to the column headings that assistive technology still reads,
and do not rely on the label alone for a value that needs units. Status colour is not the message:
the badge text says "Paid", "Pending" or "Refunded".

## Responsive and content rules

The table scrolls inside its labelled region instead of shrinking text or clipping money columns;
numeric cells stay on one line and text cells wrap anywhere. The compact size relaxes back to
comfortable cell padding on coarse pointers, so dense admin rows do not become small touch targets.
Shorten captions and headings rather than abbreviating record data, and keep column order stable
between pages. Prefer `cards` when the records are read one at a time, and keep one variant per
region. Never present a partially loaded page as a complete result set: an empty `ss-table-empty`
row must state that the query returned nothing.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-table-cell-padding` | `--ss-space-3` | Cell padding; `sm` sets `--ss-space-2`. |
| `--ss-table-cell-min-inline-size` | `5rem` | Minimum cell width: keeps text columns readable and lets the labelled region scroll instead of squeezing a column to one character. |
| `--ss-table-border-color` | `--ss-color-border` | Cell, header and card rules. |
| `--ss-table-header-color` | `--ss-color-text` | Column heading text. |
| `--ss-table-header-background` | `--ss-color-surface-subtle` | Header row fill; minimal sets transparent. |
| `--ss-table-row-hover` | `--ss-color-surface-subtle` | Row hover fill; striped uses `--ss-color-accent-subtle`, cards sets transparent. |
| `--ss-table-stripe-background` | `--ss-color-surface-subtle` | Even-row tint in `striped`. |
| `--ss-table-sticky-background` | header background | Opaque fill of the sticky heading row; minimal falls back to `--ss-color-surface`. |
| `--ss-table-sticky-offset` / `--ss-table-sticky-z` | `0` / `1` | Sticky offset and stacking for a page with a sticky site header. |
| `--ss-table-card-background` / `--ss-table-card-border-color` / `--ss-table-card-radius` | `--ss-color-surface` / border colour / `--ss-radius-control` | Card surface in `cards` mode. |
| `--ss-table-card-padding` | `--ss-space-4` | Card padding in `cards` mode. |
| `--ss-table-label-color` | `--ss-color-text-muted` | Generated cell label in `cards` mode. |
| `--ss-table-scroll-max-block-size` | `none` | Bounds the scroll region so `data-sticky` has something to stick inside. |

## Dependencies and adoption

`badge` supplies the status cells used in the reference. No JavaScript. The platform adapter owns
sorting, filtering, pagination, export, currency and locale formatting, row identifiers, any per-row
actions, the choice between table and `cards` reading, and it must not present a partially loaded
page as a complete result set.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1716)
