---
id: drawer
title: Drawer
type: component
status: reference
version: 0.3.0
tags: [design-system, overlays]
---
# Drawer

Use an edge-aligned modal for a short contextual task.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/drawer-reference.html) · [CSS](reference/drawer.css) · [Metadata](drawer.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** cart summaries, mobile filter and sort sheets, category navigation, saved-item quick views — tasks users complete without losing the page beneath.

**Avoid:** deletions or payments needing full attention, and any second drawer stacked over another layer.

| Need | Variant |
| --- | --- |
| Cart, saved items, desktop filters | `end` (default) |
| Navigation and account menus on compact screens | `start` |
| Mobile filter/sort sheets with one-handed reach | `bottom` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-drawer--*` | `end` (default), `start`, `bottom`. |
| `data-open-dialog` / `data-close-dialog` | Shared trigger/close conventions with the dialog component. |
| `.ss-drawer-handle` | Grab handle for the bottom variant only; decorative (`aria-hidden`). |
| `.ss-drawer-header` / `-title` / `-description` / `-body` / `-footer` | Slot classes; footer stacks one prominent action above a quieter one. |
| `--ss-drawer-width` | Inline size of end/start drawers (default 26rem). |

## Variants, states and behavior

The drawer reuses the native `<dialog>` contract: top layer, backdrop, focus trap and Escape
dismissal, with `dialog.js` returning focus to the trigger. End and start variants pin to the
inline edges at full height; the bottom variant becomes a sheet capped at 80dvh with a rounded top
edge and grab handle. Only one drawer may be open at a time, and a cart drawer must not open
automatically on page load.

The reference includes static `.ss-drawer-preview` surfaces so all three edges are visible without
duplicating interactive layers.

## Accessibility

Announce the drawer by its title (`aria-labelledby`), keep a visible close control, and never rely on
the backdrop click alone for dismissal. Keep the checkout action reachable above the mobile browser
chrome: the footer sits inside the drawer's scroll region, so test with the address bar visible.
Filter sheets must return focus to the "Filter" trigger when closed.

## Responsive and content rules

End/start drawers cap at 26rem and shrink to full width below that. Bottom sheets keep their primary
action in the first 480px of content. Long item lists scroll inside the body region; keep the
header (title + close) and footer (primary action) outside the scrolled area when the platform allows
position: sticky.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-drawer-width` | `26rem` | Inline size for end/start variants. |
| `--ss-drawer-backdrop` | `rgb(0 0 0 / .55)` | Scrim color. |
| `--ss-dialog-padding` | `--ss-component-dialog-padding` | Inner spacing (shared with dialog). |

## Dependencies and adoption

Depends on `dialog` for the shared dialog contract and script conventions. The platform adapter owns
cart data, filter state, focus restoration targets and analytics; the reference content is sample
data only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1896)
