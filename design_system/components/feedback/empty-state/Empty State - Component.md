---
id: empty-state
title: Empty state
type: component
status: reference
version: 0.3.0
tags: [design-system, feedback]
---
# Empty state

Explain why a region has no content and how to continue.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/empty-state-reference.html) · [CSS](reference/empty-state.css) · [Metadata](empty-state.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** expected emptiness — no search results, an empty wishlist, a first-time cart, an account section with nothing in it yet.

**Avoid:** masking a failed load, a permission limit or a rate limit; those are errors and belong to `alert`, with a retry.

| Need | Variant |
| --- | --- |
| The surrounding card, drawer or table already draws a frame | `plain` (default) |
| The region needs its own dashed frame | `panel` |
| One compact row in a drawer, sidebar or account section | `inline` |
| Recovery is obvious — remove the filter that emptied the list | primary `Clear filters` with an optional `ghost` exit |
| The region already has a stronger primary action elsewhere | style the recovery action `secondary` instead |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-empty--plain\|panel\|inline` | Container only; default is `plain`, which draws nothing. |
| `.ss-empty-icon` | Round icon chip with a decorative inline SVG (`aria-hidden="true"`); optional. |
| `.ss-empty-title` | Specific situation in one line. The class works on `<p>`, `<h2>` or `<h3>` — pick the level that fits the page. |
| `.ss-empty-description` | Reason or next step, capped by `--ss-layout-reading`; optional. |
| `.ss-empty-actions` | One primary action plus an optional quieter secondary, both from `button`. |

## Variants, states and behavior

`plain` keeps the layout only, for regions a card or drawer already frames; `panel` adds the dashed border
and an optional fill; `inline` turns the four parts into one wrapping row with a compact padding and a
body-sized title. All variants share the same icon chip, muted description and action row, so a project can
switch variants without rewriting the content.

The component is static: it has no hover, focus or disabled state of its own. The reference demonstrates
all three variants, first-use copy, a long query that must wrap, and the rule that error and permission
states are not empty states. Sample copy on the page is illustrative; real copy should name the actual
situation.

Applications decide between empty state, skeleton and error state, and they own the actions. When a filter
caused the emptiness, offer the way back instead of a dead end; when the shopper simply has not started yet,
offer the way in.

## Accessibility

Use a heading level that fits the surrounding outline — a real `<h2>` or `<h3>` carrying
`.ss-empty-title` is best when the region sits in a page section. Hide the icon chip with
`aria-hidden="true"` because it repeats the message. Announce a result count change from the surrounding
region rather than announcing the whole empty state again, and keep the language factual: "No products
match these filters", not "Oops, nothing here!". Interactive elements keep the focus behavior of `button`.

## Responsive and content rules

The title, description and action labels wrap with `overflow-wrap:anywhere`, so unbroken queries such as
`SPRING-SALE-2026-EXTENDED-DRAFT` never push the frame wider than its column at 320px. Keep the description
to one or two short sentences and one action, and reserve the inline variant for containers under roughly
24rem where a centred block would dominate. Never centre the block across the full viewport — centre it in
the named region it describes.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-empty-padding` | `--ss-space-12 --ss-space-4` | Padding of the plain and panel variants. |
| `--ss-empty-padding-compact` | `--ss-space-4` | Padding of the inline variant. |
| `--ss-empty-radius` | `--ss-component-empty-state-border-radius` | Corner radius of the panel frame. |
| `--ss-empty-background` | `transparent` | Panel fill. |
| `--ss-empty-border-color` | `--ss-color-border` | Panel dashed border colour. |

## Dependencies and adoption

`button` — actions use `.ss-button`, `.ss-button--secondary` or `.ss-button--ghost`, which keeps focus,
disabled and busy behavior consistent with the rest of the system. Copy this reference with its dependency
closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md)
and load the shared CSS once. The platform adapter owns the empty/results decision, the filter reset, the
search state and the server actions behind the buttons.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1498)
