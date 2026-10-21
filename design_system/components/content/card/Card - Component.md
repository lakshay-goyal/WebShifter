---
id: card
title: Card
type: component
status: reference
version: 0.5.0
tags: [design-system, content]
---
# Card

Group a coherent unit of content and optional actions.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/card-reference.html) · [CSS](reference/card.css) · [Metadata](card.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** order and account records, saved addresses, delivery and payment notes, comparison tiles, checkout step groups and editorial blocks.

**Avoid:** page layout (use the layout primitives), a whole clickable row hidden behind a click handler, or a nested card inside a card.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Record that needs a visible edge | `bordered` (default) | Order #1042 · Placed 14 Oct 2026 |
| Supporting note inside a panel or column | `soft` | Delivery note · Free over USD 50 |
| Tile that must separate from the canvas | `raised` | Featured collection |
| Card-shaped content inside an existing surface | `plain` | Unboxed group |
| Tile that reacts to hover or keyboard focus inside | `data-interactive` | Spring collection |
| Comparison or selection state | `data-state="selected"` | In the comparison |
| Denser or roomier inner spacing | `data-padding="none|sm|md|lg"` | order row, address card, editorial panel |

Every value in the "typical commerce copy" column is illustrative sample content, not a claim about a real store.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-card--*` | `bordered` (default), `soft`, `raised`, `plain`; each sets background, border colour and shadow. |
| `data-padding` / `ss-card--padding-*` | `md` (default, `--ss-component-card-padding`), `none` (`0`), `sm` (`--ss-space-3`), `lg` (`--ss-space-6`); `plain` starts at `0` and the attribute still overrides it. |
| `data-interactive` / `ss-card--interactive` | Hover and `:focus-within` lift: border colour and shadow only, so nothing shifts. |
| `data-state="selected"` / `ss-card--selected` | Selection reinforcement: action border, action ring and a stronger description colour. The underlying checkbox or radio owns the state. |
| `ss-card-media` | Media slot; clips a `--ss-card-media-ratio` frame (default 16:9) and can host the image component instead. |
| `ss-card-header` / `ss-card-title` / `ss-card-description` | Heading block: title (`--ss-card-title-size`, default `--ss-type-lead`) and muted description. |
| `ss-card-content` | Body content; block children keep a `--ss-space-3` rhythm. |
| `ss-card-footer` / `ss-card-actions` | Separated footer with one wrapping row of actions. |

## Variants, states and behavior

Every surface shares one rule: the variant sets `--ss-card-background`, `--ss-card-border-color` and
`--ss-card-shadow`, and the base rule reads them with theme fallbacks, so a project can restyle one
placement by re-declaring the hook. `bordered` keeps the theme border, `soft` drops the border for the
subtle surface, `raised` drops the border and adds `--ss-shadow-subtle`, and `plain` removes padding,
background and border for content that already sits on a surface.

`data-interactive` is paint-only: hover and `:focus-within` change the border colour and the shadow,
never the size or position, so a grid of tiles cannot jump while the pointer moves. The selected
state adds an action-coloured border plus a ring drawn through the separate `--ss-card-ring` shadow
slot, which means it composes with every surface and never covers the theme elevation. A checked
checkbox or radio is the real state; `data-state="selected"` is the visual echo, so colour is never
the only signal.

The reference shows four surfaces, the padding axis, the interactive lift, a selected comparison
pair, the full subpart set with media and footer, and three commerce compositions (order-history row,
saved address card, comparison tile). Values such as "Order #1042" or "USD 64.00" are illustrative;
the adapter supplies real records and owns which actions appear.

## Accessibility

Keep one meaningful heading per card (`ss-card-title`) so a screen reader user can skim a list of
records. Do not make the whole card clickable: put a real link or button in the header, content or
footer, and use `data-interactive` only to acknowledge that a child is interactive. The selected
state must be backed by a real control with a visible label, and the ring is decorative. Number,
currency and status wording belong in text, not in colour alone. Cards must stay inside the shared
focus outline rules — never remove an outline to make the surface look cleaner.

## Responsive and content rules

Cards fill the column they are given; the grid or stack that holds them owns the column count, so
prefer a layout primitive over a fixed card width. Titles wrap and body copy uses `overflow-wrap:
anywhere`, so nothing pushes a 320px viewport sideways. Keep one surface variant per page region,
keep the subpart order stable between records, and prefer `data-padding="sm"` for dense account lists
and `lg` for editorial panels. Sample or placeholder content must be labelled as such.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-card-radius` | `--ss-radius-card` | Corner radius of every surface. |
| `--ss-card-padding` | `--ss-component-card-padding` | Inner padding; `data-padding` and plain set their own. |
| `--ss-card-padding-none` / `-sm` / `-md` / `-lg` | `0` / `--ss-space-3` / `--ss-component-card-padding` / `--ss-space-6` | The four padding steps. |
| `--ss-card-background` | `--ss-component-card-background` | Fill; each variant sets its own. |
| `--ss-card-border-color` / `--ss-card-border-width` | `--ss-color-border` / `--ss-border-thin` | Border paint and weight. |
| `--ss-card-border-color-hover` | `--ss-color-text-muted` | Border colour while an interactive card is hovered or holds focus. |
| `--ss-card-shadow` / `--ss-card-shadow-hover` | no shadow / `--ss-shadow-subtle` | Resting and interactive elevation. |
| `--ss-card-ring` / `--ss-card-ring-width` | no ring / `--ss-border-strong` | Selection ring shadow and its width. |
| `--ss-card-selected-border` / `--ss-card-selected-ring` | `--ss-color-action` / 40% action ring | Selection border and ring paint. |
| `--ss-card-gap` | `--ss-space-4` | Space between subparts. |
| `--ss-card-media-ratio` / `--ss-card-media-radius` | `16 / 9` / `--ss-radius-control` | Media frame ratio and corner radius. |
| `--ss-card-title-size` / `--ss-card-title-font-weight` | `--ss-type-lead` / `--ss-weight-strong` | Title typography. |
| `--ss-card-description-color` | `--ss-color-text-muted` | Description ink; selected strengthens it to `--ss-color-text`. |
| `--ss-card-footer-border-color` | card border colour | Footer separator; defaults to the card border so variants and selection follow through. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
which records become cards, the subparts each record shows, selection handling and its persistence,
and every action destination. A card is a presentation surface: it must not be the only place a
status, price or deadline is stated.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1616)
