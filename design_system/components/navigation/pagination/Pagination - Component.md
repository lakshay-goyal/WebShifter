---
id: pagination
title: Pagination
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
