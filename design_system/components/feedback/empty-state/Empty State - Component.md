---
id: empty-state
title: Empty state
type: component
status: reference
version: 0.5.0
tags: [design-system, feedback]
---
# Empty state

Explain why a region has no content and how to continue.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/empty-state-reference.html) · [CSS](reference/empty-state.css) · [Metadata](empty-state.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** expected emptiness — no search results, a filter combination that matched nothing, an empty wishlist, a first-time bag, an account section with nothing in it yet.

**Avoid:** masking a failed load, a permission limit or a rate limit; those are errors and belong to `alert`, with a retry.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| The surrounding card, drawer or table already draws a frame | `plain` (default) | No saved items yet |
| The region needs its own dashed frame | `panel` | No products match these filters |
| One compact row in a drawer, sidebar or account section | `inline` | No saved addresses |
| Search returned nothing and the shopper needs a way forward | `search` | No results for “canvas tote” |
| Recovery is obvious — remove the filter that emptied the list | primary `Clear filters` with an optional `ghost` exit | Clear filters |
| The region already has a stronger primary action elsewhere | style the recovery action `secondary` instead | Add address |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-empty--plain\|panel\|inline\|search` | Container only; default is `plain`, which draws nothing. |
| `.ss-empty-icon` | Round icon chip with a decorative inline SVG (`aria-hidden="true"`); optional. |
| `.ss-empty-title` | Specific situation in one line. The class works on `<p>`, `<h2>` or `<h3>` — pick the level that fits the page. |
| `.ss-empty-description` | Reason or next step, capped by `--ss-empty-description-width`; optional. |
| `.ss-empty-state-suggestions` | Wrapped list of suggestion links (`<ul>` of `<li><a>`) for the search variant; each link names a real destination such as “Try canvas totes”. Optional. |
| `.ss-empty-actions` | One primary action plus an optional quieter secondary, both from `button`. |

## Variants, states and behavior

`plain` keeps the layout only, for regions a card or drawer already frames; `panel` adds the dashed border
and an optional fill; `inline` turns the parts into one wrapping row with a compact padding, a body-sized
title and a smaller icon chip; `search` opens the block into a no-results page — taller block padding, a
narrower description and room for the `.ss-empty-state-suggestions` list. All variants share the same icon
chip, muted description and action row, so a project can switch variants without rewriting the content. The
suggestions list is a standalone class: it renders correctly under any variant, not just `search`.

The component is static: it has no hover, focus or disabled state of its own. The reference demonstrates all
four variants, first-use copy, a long query that must wrap, the no-results composition with suggestions, and
the rule that error and permission states are not empty states. Sample copy and sample links on the page are
illustrative; real copy should name the actual situation and real suggestions should resolve.

Applications decide between empty state, skeleton and error state, and they own the actions. When a filter
caused the emptiness, offer the way back instead of a dead end; when the shopper simply has not started yet,
offer the way in. Echo the search term exactly as typed and never pretend that a failed request was a result.

## Accessibility

Use a heading level that fits the surrounding outline — a real `<h2>` or `<h3>` carrying
`.ss-empty-title` is best when the region sits in a page section. Hide the icon chip with
`aria-hidden="true"` because it repeats the message. Announce a result count change from the surrounding
region rather than announcing the whole empty state again, and keep the language factual: "No products
match these filters", not "Oops, nothing here!". Suggestion links are ordinary links: reachable by keyboard,
with visible focus, and named by their destination. Interactive elements keep the focus behaviour of
`button`.

## Responsive and content rules

The title, description, suggestion links and action labels wrap with `overflow-wrap:anywhere`, so unbroken
queries such as `SPRING-SALE-2026-EXTENDED-DRAFT` never push the frame wider than its column at 320px. Keep
the description to one or two short sentences, one or two suggestions and one action, and reserve the inline
variant for containers under roughly 24rem where a centred block would dominate. Keep the suggestions to
destinations the catalogue can really serve — three links that all return nothing is worse than no
suggestions. Never centre the block across the full viewport — centre it in the named region it describes.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-empty-padding` | `--ss-space-12 --ss-space-4` | Padding of the plain and panel variants. |
| `--ss-empty-padding-compact` | `--ss-space-4` | Padding of the inline variant. |
| `--ss-empty-radius` | `--ss-component-empty-state-border-radius` | Corner radius of the panel frame. |
| `--ss-empty-background` | `transparent` | Panel fill. |
| `--ss-empty-border-color` | `--ss-color-border` | Panel dashed border colour. |
| `--ss-empty-icon-size` | `3rem` | Icon chip; `--ss-empty-icon-size-compact` (2.25rem) applies to the inline variant. |
| `--ss-empty-icon-glyph-size` | `1.5rem` | Decorative glyph inside the chip. |
| `--ss-empty-icon-fill` / `--ss-empty-icon-ink` | `--ss-color-surface-subtle` / `--ss-color-text-muted` | Chip fill and glyph colour. |
| `--ss-empty-title-size` | `--ss-type-lead` | Title size; the inline variant overrides it with the body size. |
| `--ss-empty-description-color` / `--ss-empty-description-width` | `--ss-color-text-muted` / `--ss-layout-reading` | Description paint and line length. |
| `--ss-empty-suggestions-gap` / `--ss-empty-suggestions-margin` | `--ss-space-2` / `--ss-space-1` | Spacing of the suggestions list; the row gap and column gap differ. |
| `--ss-empty-actions-gap` | `--ss-space-3` | Space between the recovery actions. |
| `--ss-empty-search-gap` / `--ss-empty-search-padding` / `--ss-empty-search-padding-inline` | `--ss-space-3` / `--ss-space-16` / `--ss-space-4` | Search variant rhythm. |
| `--ss-empty-search-description-width` | `32rem` | Line length of the description in the search variant. |

## Dependencies and adoption

`button` — actions use `.ss-button`, `.ss-button--secondary` or `.ss-button--ghost`, which keeps focus,
disabled and busy behavior consistent with the rest of the system. Copy this reference with its dependency
closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md)
and load the shared CSS once. The platform adapter owns the empty/results decision, the filter reset, the
search state, the suggestion list and the server actions behind the buttons.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1498)
