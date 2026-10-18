---
id: icon
title: Icon
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Icon

Provide a consistent vector symbol for a known concept.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/icon-reference.html) · [CSS](reference/icon.css) · [Metadata](icon.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** reinforcing a label the shopper already sees, or marking a state inside a control that supplies its own accessible name.

**Avoid:** icons with unclear standalone meaning, decorative icons that add clutter, and icons that replace a word the shopper needs.

| Need | Variant |
| --- | --- |
| Body text, buttons and dense meta rows | `md` (default, 1.25rem) |
| Inline chips and table cells | `sm` (1rem) |
| Empty states and feature rows | `lg` (1.5rem) |
| Quiet secondary note | `data-emphasis="muted"` |
| Confirmation or a brand accent | `data-emphasis="emphasis"` |
| Color from the surrounding control | no emphasis value (default) |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-size` / `ss-icon--sm|lg` | `sm` 1rem, default 1.25rem, `lg` 1.5rem through the `--ss-icon-size` hook. |
| `data-emphasis` / `ss-icon--*` | `inherit` (default), `muted` (`--ss-color-text-muted`) or `emphasis` (`--ss-color-action`). |
| artwork | One inline `<svg>` with a 24 by 24 `viewBox`, no presentation color, and paths that read at 1rem. |
| text alternative | `aria-hidden="true"` when a visible label or control name carries the meaning; `role="img"` plus `aria-label` when the icon is the only indicator. |
| `ss-icon-row` / `ss-icon-item` | Optional wrappers that lay out an icon with its label and wrap at narrow widths. |

## Variants, states and behavior

Icons have no interaction states of their own: they inherit `currentColor`, so hover, focus, selected
and disabled color changes arrive from the parent control and never need an icon-specific rule. The
stroke width and cap/join treatment are fixed by `--ss-icon-stroke` and the base rule, which keeps a
mixed set of drawings looking like one family. Because size is a hook, an icon inside a control can
be resized without touching the drawing.

Icon buttons and icon-only controls belong to their own components: this reference never places an
icon on an interactive element, so no focus or hover treatment is defined here. The reference shows
all three sizes, both emphasis values, a standalone `role="img"` indicator and a stroke-weight
override. Decorative meaning must be repeated in text somewhere nearby.

## Accessibility

Use `aria-hidden="true"` on decorative SVGs and let the visible label carry the meaning. A
standalone icon needs `role="img"` with a short, stable `aria-label`, and should still be avoided
when a word would fit. Never remove the shared focus outline from a control because an icon replaced
its label. Icons are not a substitute for text in prices, statuses or delivery promises.

## Responsive and content rules

Icons scale from the hook and never distort: keep the square ratio and the 24-unit drawing grid.
Ensure a hit area belongs to the parent control, not the SVG, and keep at least 1.5rem between
adjacent tappable icons. Use one stroke weight and one corner treatment per product set; icons from
different families look broken even at the same size.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-icon-size` | `1.25rem` | Width and height of the icon; `sm` sets 1rem, `lg` sets 1.5rem. |
| `--ss-icon-stroke` | `2` | Stroke width for every icon, used to match a heavier or lighter brand face. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The adapter owns which icon
set ships, how it is bundled or sprited, and the mapping from platform status values to the correct
symbol; record license and provenance for any third-party artwork.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1572)
