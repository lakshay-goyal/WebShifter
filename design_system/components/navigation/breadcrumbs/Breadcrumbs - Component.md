---
id: breadcrumbs
title: Breadcrumbs
type: component
status: reference
version: 0.2.0
tags: [design-system, navigation]
---
# Breadcrumbs

Show a page’s position within a hierarchy.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/breadcrumbs-reference.html) · [CSS](reference/breadcrumbs.css) · [Metadata](breadcrumbs.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Nested product categories, content and administration.

**Avoid:** Representing browsing history or a single-level site.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| items | Ordered ancestors with URLs. |
| current | Last item text or aria-current=page link. |

## Variants, states and behavior

Ancestor links and current page. There is no disabled breadcrumb state.

Each ancestor navigates. Do not infer the trail from browser history.

## Accessibility

Wrap an ordered list in nav labelled Breadcrumb. Decorative separators stay out of the accessible name.

## Responsive and content rules

Wrap long trails rather than clip them; an abbreviated middle must remain accessible.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `gap` | `--ss-space-2` |
| `font size` | `--ss-type-small` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1204)
