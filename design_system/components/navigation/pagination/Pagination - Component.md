---
id: pagination
title: Pagination
type: component
status: reference
version: 0.2.0
tags: [design-system, navigation]
---
# Pagination

Move between stable, addressable pages of results.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/pagination-reference.html) · [CSS](reference/pagination.css) · [Metadata](pagination.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Catalogs and long record lists.

**Avoid:** Small lists that fit comfortably on one page.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| page / total | Current page and known count. |
| href | Route preserving query/filter/sort. |
| previous / next | Omit unavailable links. |

## Variants, states and behavior

Current page, previous, next and available destinations. Unavailable navigation is plain text or omitted.

Use URL links so history and refresh work. Preserve filters and sorting between pages.

## Accessibility

Named nav; aria-current=page identifies the active link. Link labels include “Page” when numbers are ambiguous.

## Responsive and content rules

Wrap controls. Collapse the numbered range for long lists while retaining first/last and previous/next access.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `gap / radius` | `--ss-space-2 / --ss-radius-control` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1226)
