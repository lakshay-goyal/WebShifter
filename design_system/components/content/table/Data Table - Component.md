---
id: table
title: Data table
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Data table

Compare structured records by row and column.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/table-reference.html) · [CSS](reference/table.css) · [Metadata](table.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Orders, inventory and business reports.

**Avoid:** Page layout or small key-value descriptions.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| caption | Required topic. |
| headings | th with correct scope. |
| rows | Stable record keys in framework adapters. |
| overflow | Named focusable wrapper when scrolling is necessary. |

## Variants, states and behavior

Default, loading, empty and error belong to the containing region. Sortable columns need a separate button and aria-sort implementation.

Reference is static. Row actions must be explicit controls rather than making entire rows clickable.

## Accessibility

Native table semantics remain intact. Row headings identify records; do not replace cells with generic flex boxes.

## Responsive and content rules

Horizontal overflow stays within a labelled region. Keep critical columns and headings visible; a card view needs separate reading-order design.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-table-cell-padding` | `--ss-space-3` |
| `header background` | `--ss-color-surface-subtle` |

## Dependencies and adoption

`badge`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1716)
