---
id: table
title: Data table
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Data table

Compare structured records by row and column.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/table-reference.html) · [CSS](reference/table.css) · [Metadata](table.component.json)

## Choose this component

**Use:** Orders, inventory and business reports.

**Avoid:** Page layout or small key-value descriptions.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`badge`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
