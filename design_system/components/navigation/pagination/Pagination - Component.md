---
id: pagination
title: Pagination
type: component
status: reference
version: 0.5.0
tags: [design-system, navigation]
---
# Pagination

Move between stable, addressable pages of results.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/pagination-reference.html) · [CSS](reference/pagination.css) · [Metadata](pagination.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** catalogues, search results, order history and any list where every page has a real address.

**Avoid:** short lists that fit one screen, and infinite scroll alone — visitors need an addressable position for sharing and back navigation.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Collection grids and record lists | `boxed` (default) | 1 2 3, Next |
| Editorial layouts and softer search results | `pill` | Previous 4 5 6 Next |
| Dense footers and secondary result rails | `minimal` | 1 2 3 |
| Append the next chunk instead of changing page | `load-more` | Load 24 more products |
| Dense desktop tables | `data-size="sm"` | — |
| Default 44px controls | `data-size="md"` (default) | — |
| Unavailable step | plain `<span>` or `.ss-pagination-disabled` | Previous |
| Result count or position line | `.ss-pagination-summary` | Showing 1–24 of 156 products |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-pagination--*` | `boxed` (default), `pill`, `minimal` or `load-more`. |
| `data-size` / `ss-pagination--*` | `sm` (36px) or `md` (44px, the default); `small` and `medium` are aliases. `sm` grows back to 44px on coarse pointers. |
| pages | Real URLs preserving filters, sorting and search terms. |
| current | `aria-current="page"` on the link for the page being viewed. |
| previous / next | Links while a step exists; plain text (or `.ss-pagination-disabled`) when it does not. |
| ellipsis | Decorative `span aria-hidden="true"`; never a link. |
| `ss-pagination-summary` | Results count (“Showing 1–24 of 156 products”) or position (“Page 2 of 8”) for narrow screens and long ranges. |
| `ss-pagination-load-more` | Full-width outline block for the load-more alternative; styles a real `<a href>` (preferred, crawlable) or a `<button>` when the adapter appends client-side and keeps paged URLs elsewhere. |
| `ss-pagination-noscript` | Small muted line carrying the paged link set for visitors without JavaScript. |

## Variants, states and behavior

All variants share one control box, one hover treatment and one current-page fill; only radius, edge
and current paint change — `load-more` collapses the list into a single full-width block. The
reference shows each variant plus the current, unavailable, collapsed-range, narrow, size and
load-more states.

Links are the source of truth: they update the URL, so history, refresh and sharing all work and the
adapter keeps filters between pages. Hover changes paint only. Unavailable steps are text, so they
are not focusable and have no hover state. Below 40rem the numbered pages collapse to Previous, the
current page and Next, with the summary line stating the position — the collapse is CSS only, so the
URLs still exist for visitors who need them.

Pagination and load more answer different needs. Keep pagination when position matters — shareable
URLs, back navigation, B2B and SEO-sensitive catalogues — and reach for `load-more` when the list is
a browsing aid and the visitor keeps scrolling. A load-more control is still a real
`<a href="?page=2">`: the adapter intercepts the click, appends the next chunk, sets `aria-busy="true"`
while it waits, and announces the new count. When the framework forces a `<button>`, keep the paged
URLs in the document (a pager, a `noscript` line or a sitemap-backed link set) so crawlers and
no-JavaScript visitors still reach every page. Sorting never resets the page to a stale value, and
returning to a list should restore the previous scroll position.

## Accessibility

Wrap the list in `nav` with a unique `aria-label` such as “Results pages”. Numbered links carry
`aria-label="Page 4"` when the bare number is ambiguous, and exactly one link is marked
`aria-current="page"`. The ellipsis is hidden from assistive technology. Do not disable a step with
`aria-disabled` on a link that still navigates — render text instead. Announce appended results and
count changes politely, and keep the results count in the document rather than replacing the whole
grid silently.

## Responsive and content rules

The list wraps at 320px and every control keeps its 44px target (`sm` only shrinks on fine pointers).
Keep first, last, the current neighbourhood and both steps when a range is long. Page labels never
truncate: they are two or three characters, and the summary line carries the longer text. Write the
results line from the real result set — “156 products” is sample copy in this reference.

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
| `--ss-pagination-control-size` | `--ss-control-height` | Control box; `sm` sets 36px (44px on coarse pointers) and `md` keeps 44px. |
| `--ss-pagination-padding-x` | `--ss-space-3` | Inline padding inside a control. |
| `--ss-pagination-font-size` | inherit | Control label size; `sm` sets the small type size. |
| `--ss-pagination-load-more-color` | `--ss-color-text` | Load-more label color. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns page URLs, filter and sort
propagation, result counts, the append behaviour behind load more and the decision of which range to
render. Keep server rendering: a pager built from client state alone breaks refresh, sharing and back
navigation.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1226)
