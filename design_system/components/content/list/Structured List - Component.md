---
id: list
title: Structured list
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Structured list

Present related content in a readable sequence.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/list-reference.html) · [CSS](reference/list.css) · [Metadata](list.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product specifications, order summaries, delivery and returns detail, and materials or care information inside cards.

**Avoid:** multidimensional comparison (use the table), or long editorial copy that should be prose.

| Need | Variant |
| --- | --- |
| Specification list where each row matters on its own | `divided` (default) |
| Dense spec table inside a panel, with a reading guide | `striped` |
| Order, account or summary rows in tight vertical space | `compact` |
| Term-and-value rows inside a product or delivery card | `inline` |
| A single policy link inside one value | inline link inside `dd` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-description-list--*` | `divided` (default), `striped`, `compact`, `inline`. |
| root element | `<dl class="ss-description-list">`; each row is a `<div>` that keeps the `<dt>`/`<dd>` pairing valid. |
| term (`dt`) | Short label; holds a flexible 10rem base and keeps its weight. |
| value (`dd`) | The content; holds a flexible 14rem base, wraps anywhere and allows inline links. |
| `--ss-list-gap` | Row gap and, in the divided rhythm, the padding below the separator. |

## Variants, states and behavior

The list is static. There is no hover, focus, active, disabled or busy styling, and rows must not be
made clickable — a link inside a value is a normal inline link whose hover and focus come from the
foundation. The rhythm rules only adjust spacing, separators and background: `divided` keeps a
`--ss-list-border-color` rule under every row except the last, `striped` drops the gap and tints odd
rows with the subtle surface, `compact` uses the small type size with a `--ss-space-2` gap, and
`inline` removes separators and bottom padding so the list can sit inside a card.

The reference shows all four rhythms, a long value that wraps, a value containing a link and the
canonical specification summary. Sample values such as "18 litres" or "Within 2 business days" are
illustrative; the adapter supplies real product and delivery data.

## Accessibility

Keep the native `dl`/`dt`/`dd` structure: it is what lets assistive technology announce a term and
its value as a pair. Do not rebuild the same layout from generic containers, and do not add listbox
or option roles — a selectable list is a different contract. Terms describe their value, so avoid
duplicating the same wording in both. If a value contains a link, make the link text say where it
goes rather than "click here".

## Responsive and content rules

Each row is a wrapping flex line: the term holds roughly 10rem and the value grows, then the pair
stacks when the container is narrow. Long values wrap anywhere so nothing pushes past 320px. Prefer
`compact` for order summaries inside a drawer and `inline` inside product cards, and keep one
rhythm per panel so scanning stays predictable.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-list-gap` | `--ss-space-3` | Gap between rows and the row padding in the divided rhythm; striped sets 0, compact and inline set `--ss-space-2`. |
| `--ss-list-border-color` | `--ss-color-border` | Separator color of the divided rhythm. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
which product or order fields appear, unit formatting and localization, and the destinations of any
links inside values.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1824)
