---
id: card
title: Card
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Card

Group a coherent unit of content and optional actions.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/card-reference.html) · [CSS](reference/card.css) · [Metadata](card.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product and collection summaries, account and order records, cart and checkout step groups, editorial or help blocks.

**Avoid:** wrapping every paragraph in a bordered box, or using a card as a clickable container instead of a real link or button.

| Need | Variant |
| --- | --- |
| Record, plan or settings block that needs a visible edge | `bordered` (default) |
| Supporting information inside an existing surface | `soft` |
| Card that lifts off the canvas (featured item) | `raised` |
| Card-shaped content inside a drawer, dialog or panel | `plain` |
| Card whose content is reachable by a link inside it | `data-interactive` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-card--*` | `bordered` (default), `soft`, `raised`, `plain`; each sets the surface hooks. |
| `data-interactive` / `ss-card--interactive` | Adds hover and `:focus-within` border and shadow changes. The card itself stays non-interactive. |
| `ss-card-media` | Optional media frame: clips a 16:9 child image with the control radius. |
| `ss-card-header` | Title and description group; a small grid gap. |
| `ss-card-title` | Heading-sized title at the surrounding level. |
| `ss-card-description` | Small muted supporting line. |
| `ss-card-content` | Body slot; direct children keep a `--ss-space-3` rhythm. |
| `ss-card-footer` | Separated row (rule plus `--ss-space-4` padding) for status and actions. |
| `ss-card-actions` | Wrapping action row inside the footer. |

## Variants, states and behavior

Every surface maps onto the same hooks: the variant rule declares `--ss-card-background`,
`--ss-card-border-color`, `--ss-card-shadow` and (for plain) `--ss-card-padding`, and the base rule
reads them with theme-token fallbacks. A card is a container, not a control: the default state is
static, `data-interactive` changes only border color and shadow on hover or when focus moves inside,
and no variant has active, disabled or busy styling. Because focus-within is part of the interactive
state, the keyboard outline of the inner link or button must stay visible — never replace it with a
card-level outline.

The reference shows all four surfaces, the media, header, title, description, content, footer and
actions slots, the interactive state and a hook override. Sample copy and the placeholder
illustration are illustrative; the adapter supplies real product, order and delivery data.

## Accessibility

Use `article` only when the card is independently meaningful, and keep a real heading at the right
level. Interactive behaviour must come from a link or button inside the card, not from click
handlers on the container; never nest a button inside a link or the other way round. Descriptions
must add information rather than repeat the title, and any status shown in the footer must also be
readable as text.

## Responsive and content rules

Cards stretch to the column and never set a fixed width, so grids wrap cleanly at 320px. Titles
wrap, descriptions stay short, and actions wrap under each other instead of shrinking. Keep one
surface variant per grid so tiles look like a set, avoid more than one footer row, and prefer `plain`
when the surrounding layout already provides a border.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-card-radius` | `--ss-radius-card` | Corner radius of every surface. |
| `--ss-card-padding` | `--ss-component-card-padding` | Inner padding; the plain variant sets 0. |
| `--ss-card-background` | `--ss-color-surface` | Fill; each variant declares its own. |
| `--ss-card-border-color` | `--ss-color-border` | Border and footer separator color. |
| `--ss-card-shadow` | `none` | Elevation; the raised variant uses `--ss-shadow-subtle`. |
| `--ss-card-gap` | `--ss-space-4` | Space between subparts. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
the data in each slot, the link or button in the actions row, and any analytics — it must not turn
the container into an unlabelled click target. Product cards, metric cards and cart rows build on
this component.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1616)
