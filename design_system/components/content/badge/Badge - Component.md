---
id: badge
title: Badge
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Badge

Attach a short status or category to an item.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/badge-reference.html) · [CSS](reference/badge.css) · [Metadata](badge.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product promotion chips, merchandising flags, order and payment status, cart availability notes.

**Avoid:** primary actions, clickable filters, or meaning carried by color alone. A removable tag is a different, interactive component.

| Need | Variant |
| --- | --- |
| Promotion or discount the shopper must not miss | `solid` |
| Status at rest in a table, card or cart line | `soft` (default) |
| Quiet metadata beside a title (made to order) | `outline` |

Tone is chosen separately: `neutral` for draft or archived, `info` for merchandising
context, `success` for confirmed money or a live promotion, `warning` for stock or payment
that needs attention, `danger` for blocking problems.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-badge--*` | `soft` (default), `solid`, `outline`. |
| `data-tone` / `ss-badge--*` | `neutral` (default), `info`, `success`, `warning`, `danger`. |
| `data-size` / `ss-badge--sm` | `sm` sets 0.75rem text; default is 0.875rem. There is no `lg`. |
| `data-shape` / `ss-badge--square` | `pill` (default) or `square` for tag-like collections. |
| `ss-badge-dot` | Optional `<span class="ss-badge-dot" aria-hidden="true"></span>` for live status; it repeats the label rather than replacing it. |
| label | Short, explicit, visible wording. Labels may wrap. |
| `ss-badge-row` | Flex wrapper with wrapping and `--ss-space-2` gaps for a group of badges. |

## Variants, states and behavior

Appearance and tone are independent axes: the tone rules declare `--ss-badge-tone` and
`--ss-badge-tone-subtle`, and the appearance rule maps those onto fill and ink. `soft` paints
tone text on the matching subtle fill, `solid` paints the surface color on the tone fill, and
`solid` was contrast-checked at 4.5:1 or better across every brand and mode. `outline` keeps a
transparent fill and draws the border with `currentColor`, so it follows the tone automatically.

The badge is static. It has no hover, focus, active, disabled or busy state of its own; when placed
inside a link or button it inherits that control's states, and the inherited focus outline must stay
visible. The reference shows all three appearances, all five tones in the soft appearance, both
sizes, both shapes, the dot and a long label; the 320px case relies on `max-inline-size` and
`overflow-wrap` instead of truncation.

Sample copy such as "Only 2 left" or "70% off" is illustrative. Wire it to real inventory,
pricing or payment state — never to invented scarcity.

## Accessibility

Keep status wording visible; the dot and any color are redundant with the label. Do not make a
status badge keyboard-focusable unless the contract defines a real link or filter target. When a
badge communicates a change that the shopper must be told about, announce it through the
containing live region rather than adding a second one.

## Responsive and content rules

Badges shrink and wrap with their container. Let long localized labels wrap onto two lines inside
table cells and cards instead of pushing the layout wider. Use one shape and size per collection
grid so scanning stays predictable, and keep at most one `solid` badge in a media area.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-badge-radius` | `--ss-radius-pill` | Pill radius; the square shape sets `--ss-radius-small`. |
| `--ss-badge-background` | `--ss-color-surface-subtle` | Fill; each tone and appearance sets its own default. |
| `--ss-badge-color` | `--ss-color-text` | Label color. |
| `--ss-badge-border-color` | `transparent` | Border; the outline variant uses `currentColor`. |
| `--ss-badge-font-size` | `--ss-component-badge-font-size` | Label size; small sets 0.75rem. |
| `--ss-badge-padding-y` | `--ss-space-1` | Block padding. |
| `--ss-badge-padding-x` | `--ss-space-2` | Inline padding. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
the mapping from real order, inventory and promotion state to tone, and must not present stale
state as current.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1530)
