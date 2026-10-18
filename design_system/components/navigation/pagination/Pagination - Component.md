---
id: pagination
title: Pagination
type: component
status: reference
version: 0.3.0
tags: [design-system, navigation]
---
# Pagination

Move between stable, addressable pages of results.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/pagination-reference.html) · [CSS](reference/pagination.css) · [Metadata](pagination.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** catalogues, search results, order history and any list where every page has a real address.

**Avoid:** short lists that fit one screen, and infinite scroll alone — visitors need an addressable position for sharing and back navigation.

| Need | Variant |
| --- | --- |
| Collection grids and record lists | `boxed` (default) |
| Editorial layouts and softer search results | `pill` |
| Dense footers and secondary result rails | `minimal` |
| Unavailable step | plain `<span>` or `.ss-pagination-disabled` |
| Narrow viewport position line | `.ss-pagination-summary` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-pagination--*` | `boxed`, `pill` or `minimal`. |
| pages | Real URLs preserving filters, sorting and search terms. |
| current | `aria-current="page"` on the link for the page being viewed. |
| previous / next | Links while a step exists; plain text (or `.ss-pagination-disabled`) when it does not. |
| ellipsis | Decorative `span aria-hidden="true"`; never a link. |
| `ss-pagination-summary` | “Page 2 of 8” line for narrow screens and long ranges. |

## Variants, states and behavior

All variants share one control box (min 44px), one hover treatment and one current-page fill; only
radius, edge and current paint change. The reference shows each variant plus current, unavailable,
collapsed range and narrow-summary states.

Links are the source of truth: they update the URL, so history, refresh and sharing all work and the
adapter keeps filters between pages. Hover changes paint only. Unavailable steps are text, so they
are not focusable and have no hover state. Below 40rem the numbered pages collapse to Previous, the
current page and Next, with the summary line stating the position — the collapse is CSS only, so the
URLs still exist for visitors who need them.

## Accessibility

Wrap the list in `nav` with a unique `aria-label` such as “Results pages”. Numbered links carry
`aria-label="Page 4"` when the bare number is ambiguous, and exactly one link is marked
`aria-current="page"`. The ellipsis is hidden from assistive technology. Do not disable a step with
`aria-disabled` on a link that still navigates — render text instead.

## Responsive and content rules

The list wraps at 320px and every control keeps its 44px target. Keep first, last, the current
neighbourhood and both steps when a range is long. Page labels never truncate: they are two or three
characters, and the summary line carries the longer text.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-pagination-gap` | `--ss-component-pagination-gap` | Space between page controls. |
| `--ss-pagination-radius` | `--ss-radius-control` | Control radius; `pill` uses the pill radius. |
| `--ss-pagination-border-color` | `--ss-color-border` | Control edge; transparent for `minimal`. |
| `--ss-pagination-border-color-hover` | `--ss-color-text-muted` | Control edge on hover. |
| `--ss-pagination-current-background` | `--ss-color-action` | Current page fill. |
| `--ss-pagination-current-color` | `--ss-color-on-action` | Current page text. |
| `--ss-pagination-disabled-color` | `--ss-color-text-muted` | Unavailable Previous and Next text. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns page URLs, filter and sort
propagation, result counts and the decision of which range to render. Keep server rendering: a
pager built from client state alone breaks refresh, sharing and back navigation.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1226)
