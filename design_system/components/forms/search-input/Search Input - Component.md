---
id: search-input
title: Search input
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Search input

Enter and submit a query with a clear accessible name.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/search-input-reference.html) · [CSS](reference/search-input.css) · [Metadata](search-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** header search, search result pages, order lookup and search scoped to one collection.

**Avoid:** filter panels (use the filter controls directly), very short option sets, and any field where the query is not submitted to a route. Do not autosubmit on every keystroke: it makes the field unusable with a screen reader and floods the backend.

| Need | Variant |
| --- | --- |
| Default header or results-page search | `bar` |
| Rounded bar in a marketing band or narrow column | `pill` |
| Light search on account, help or order-tracking pages | `minimal` |
| Hero or empty results page | `bar` with `.ss-input--lg` |
| Query already entered | value + the platform clear affordance |
| Request in flight | `aria-busy="true"` + status line |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `class` | `ss-search` on the `<form>`; `role="search"` and `aria-label` when it is the page's search landmark. |
| `data-variant` / `ss-search--pill\|minimal` | Optional appearance; the base class is the `bar` appearance. |
| field slot | `.ss-field` with a visible `<label for>`; the reference keeps the label visible on every variant. |
| icon slot | `.ss-input-group` plus a decorative `.ss-input-icon`; the shared input reserves the inline padding. |
| input | `class="ss-input"` and `type="search"` with `name="q"`. |
| action slot | A real `.ss-button` submit button with the visible word "Search". |
| status slot | `<p role="status">` (the canonical demo adds `data-search-status`) for the result count or an empty-state hint. |
| size | `.ss-input--lg` (and a matching large button) for hero placements; default is the 44px control. |

## Variants, states and behavior

`bar` is the base presentation. `pill` rounds the input *and* the submit button through
`--ss-search-radius`. `minimal` removes the box, keeps only the block-end rule and pairs with a ghost
button for quiet pages. The reference shows all three appearances plus the large size, a filled query
and the pending state.

States: empty (placeholder only), filled (`type="search"` keeps the platform's clear control — a
persistent clear button is an adapter addition), focus-within (the shared input focus border plus the
shared outline), pending (`aria-busy="true"` sets a progress cursor while the status line explains what
is happening) and submitted (the status line reports the query). The bundled script answers locally so
the reference page never navigates; the platform adapter owns the search route, debouncing, result
count, empty state and history. Submitting with Enter works because it is a real form.

## Accessibility

The submit button must be a real `<button type="submit">` with the visible word "Search" — an icon-only
button needs its own `aria-label`. Keep a visible label; a visually hidden label
(`.ss-sr-only`) is acceptable in a compact header where the search icon and the landmark name already
carry the meaning. Announce results through the status region instead of moving focus, and never
replace the query text while the shopper is typing.

## Responsive and content rules

The form is a wrapping flex row: the field keeps a 14rem base and the button drops below it on narrow
screens, so nothing overflows at 320px. Keep placeholder text to a hint, not a label. Long queries
scroll inside the input. When the platform limits header space, move the search behind a disclosure
rather than removing the label silently.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-search-radius` | `--ss-radius-control` | Input and submit button radius; `pill` sets `--ss-radius-pill`. |
| `--ss-search-background` | `--ss-color-surface` | Search field fill; `minimal` sets `transparent`. |

The field, its label, help and error text come from the `field` and `text-input` conventions
(`--ss-field-gap`, `--ss-input-radius`, `--ss-input-background`, `--ss-input-padding-x`), and the
submit button keeps every `button` hook (`--ss-button-radius`, `--ss-button-background`).

## Dependencies and adoption

`field` and `button` (plus their shared input and token dependencies). The bundled `search-input.js` is
demonstration-only: it prevents the submit, reads the `q` field and writes a local status message for
every form marked with `data-demo-search`. The platform adapter owns the search route, request
debouncing, result counts, empty results, suggestions and analytics.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1140)
