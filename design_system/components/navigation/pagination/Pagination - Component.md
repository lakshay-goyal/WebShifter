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

## Choose this component

**Use:** Catalogs and long record lists.

**Avoid:** Small lists that fit comfortably on one page.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1226)
