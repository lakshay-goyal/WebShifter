---
id: table
title: Data table
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Data table

Compare structured records by row and column.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/table-reference.html) · [CSS](reference/table.css) · [Metadata](table.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** orders, fulfillment, inventory, customers, payouts and refund reporting — anything read across rows and down columns.

**Avoid:** page layout, small key-value descriptions (use the structured list), or making whole rows clickable.

| Need | Variant |
| --- | --- |
| Default reporting table with a visible header | `standard` (default) |
| Longer table where the eye must hold a row | `striped` |
| Table inside a card, drawer or dialog that already has edges | `minimal` |
| Dense admin list | `data-size="sm"` |
| Money, counts or quantities | `ss-table-num` cell |
| Region with no matching records | `ss-table-empty` row |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-table--*` | `standard` (default), `striped`, `minimal`; each remaps header fill, row hover and borders. |
| `data-size` / `ss-table--sm` | `sm` sets the small type size and `--ss-space-2` cell padding; default is `--ss-space-3`. |
| `ss-table-scroll` | Named, focusable scroll region: `role="region"`, `aria-label`, `tabindex="0"`. Required when the table can exceed the viewport width. |
| `caption` | Visible topic for the table, styled at the top left. |
| `th scope="col"` / `th scope="row"` | Column headings and the row identifier; at least one is needed for a readable table. |
| `ss-table-num` | Numeric cell: aligned to the end with tabular numerals. |
| `ss-table-empty` | Full-width cell that explains why there are no rows. |

## Variants, states and behavior

Rows are static content with one interactive affordance: a hover fill that helps tracking. `striped`
tints even rows with the subtle surface and switches hover to the accent subtle fill so both are
distinguishable; `minimal` removes horizontal padding and row rules and leaves one rule under the
header; the compact size reduces type and padding together. Sortable columns, selection, pagination
and row actions are separate controls: a sortable heading needs its own button and `aria-sort`, and
row actions must be explicit controls rather than a click handler on the row.

The reference shows all three variants, the compact size, tabular numeric columns with a negative
amount, a long wrapping cell, the empty state and the canonical orders table. Status cells use the
badge component; sample orders, customers and totals are illustrative.

## Accessibility

Keep native table semantics: `caption`, `thead`, `tbody`, `th` with `scope`, and one `td` per cell —
do not rebuild rows from generic containers. Give the scroll region a name and keep it focusable so
keyboard users can read a table wider than 320px, and never let a fixed column width push the page
itself sideways. Status color is not the message: the badge text says "Paid", "Pending" or
"Refunded".

## Responsive and content rules

The table scrolls inside its labelled region instead of shrinking text or clipping money columns;
numeric cells stay on one line and text cells wrap anywhere. The compact size relaxes back to
comfortable cell padding on coarse pointers, so dense admin rows do not become small touch targets.
Shorten captions and headings rather than abbreviating record data, and keep column order stable
between pages. For genuinely narrow screens, a card-per-record view is a separate composition, not
a CSS trick on the table.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-table-cell-padding` | `--ss-space-3` | Cell padding; the compact size sets `--ss-space-2`. |
| `--ss-table-border-color` | `--ss-color-border` | Cell and header rules. |
| `--ss-table-header-color` | `--ss-color-text` | Column heading text. |
| `--ss-table-header-background` | `--ss-color-surface-subtle` | Header row fill; minimal sets transparent. |
| `--ss-table-row-hover` | `--ss-color-surface-subtle` | Row hover fill; striped uses `--ss-color-accent-subtle`. |

## Dependencies and adoption

`badge` supplies the status cells used in the reference. No JavaScript. The platform adapter owns
sorting, filtering, pagination, export, currency and locale formatting, row identifiers and any per
row actions; it must not present a partially loaded page as a complete result set.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1716)
