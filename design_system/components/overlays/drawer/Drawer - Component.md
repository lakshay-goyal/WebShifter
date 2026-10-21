---
id: drawer
title: Drawer
type: component
status: reference
version: 0.5.0
tags: [design-system, overlays]
---
# Drawer

Use an edge-aligned modal for a short contextual task.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/drawer-reference.html) · [CSS](reference/drawer.css) · [Metadata](drawer.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** cart summaries, mobile filter and sort sheets, category navigation, saved-item quick views — tasks users complete without losing the page beneath.

**Avoid:** deletions or payments needing full attention, and any second drawer stacked over another layer.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Mini-cart, saved items, desktop filters | `end` (default) | Your bag, Saved items |
| Navigation and account menus on compact screens | `start` | Browse categories |
| Mobile filter or sort sheet with one-handed reach | `bottom` | Filter and sort |
| Mobile filters with batch Apply and Reset | `filter` | Filters, Apply filters |
| Mini-cart with line items and a pinned summary | `cart` | Your bag, Checkout |
| Full-screen mobile navigation | `full` | Shop menu |

`data-size="sm|md|lg"` sets the width preset 20rem, 26rem (default) and 32rem (`small`, `medium`, `large` remain accepted aliases) and the bottom-sheet height cap 60dvh, 80dvh and 92dvh. `full` overrides the size axis. End and start drawers stay at `100dvh`; only the bottom variant caps its height.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-drawer--*` | One of the six appearances above; default is `end`. |
| `data-size` / `ss-drawer--*` | Width preset and bottom-sheet height cap; default `md`. |
| `data-open-dialog` / `data-close-dialog` | Shared trigger/close conventions with the dialog component; any close control inside the drawer works. |
| `.ss-drawer-handle` | Grab handle for the bottom variant only; decorative (`aria-hidden`). |
| `.ss-drawer-header` / `-title` / `-description` / `-body` / `-footer` | Slot classes; the header and footer stay pinned while `.ss-drawer-body` scrolls. |
| `.ss-drawer-items` / `-item` / `-item-media` / `-item-title` / `-item-meta` / `-item-price` | Mini-cart line composition; adopt the cart-item component when a line needs quantity controls and undo. |
| `.ss-drawer-summary` / `-summary-row` / `-summary-row--total` | Subtotal, shipping and total rows inside a pinned footer. |
| `.ss-drawer-note` | Muted supporting line (free-shipping threshold, policy note). |
| `.ss-drawer-nav` | Full-height navigation list for the start and full variants; 44px rows. |
| `.ss-drawer-preview` / `--sized` | Gallery-only static surfaces; `--sized` keeps the preset width so size comparisons are visible. |
| `--ss-drawer-width` | Inline size of end, start, filter and cart drawers. |

## Variants, states and behavior

The drawer reuses the native `<dialog>` contract: top layer, `::backdrop` scrim, focus containment, Escape dismissal and focus return to the trigger through `drawer.js`. The drawer is a flex column, so the header and footer stay visible while the body scrolls; on `cart` and `filter` the footer carries the pinned summary and the primary action, separated from the body by a top border. End and start variants pin to the inline edges at full height and every variant spans its full edge — the modal inset never leaves a strip of the page showing; bottom becomes a sheet capped by `--ss-drawer-max-block-size` with a rounded top edge and grab handle; full takes the whole viewport.

States are open and closed, driven by the platform. Only one drawer may be open at a time, and a cart drawer must not open automatically on page load or on every quantity change — it opens from the cart trigger and after an explicit add, and it stays open while line edits are in flight. Static `.ss-drawer-preview` surfaces in the reference demonstrate the edges without duplicating interactive layers. Swipe-to-close and edge-drag gestures are adapter enhancements; never make a gesture the only way to close.

## Accessibility

Announce the drawer by its title (`aria-labelledby`), add `aria-describedby` when a summary line completes the name, and keep a visible ≥44px close control — never rely on the backdrop click alone. Focus moves inside on open, Escape closes, and the filter drawer must return focus to the "Filter" button when it closes. Keep the primary action reachable above the mobile browser chrome: bottom sheets and pinned footers add `env(safe-area-inset-bottom)` to their bottom padding through `--ss-drawer-safe-area`. Announce quantity and subtotal changes politely without moving focus.

## Responsive and content rules

The cart drawer is 320–400px on desktop (`min(25rem, 95%)`) and 80–95% on a phone; the filter drawer is about 80% wide; end, start and reference drawers default to 26rem and never exceed the viewport. Bottom sheets cap at 80dvh by default with the primary action inside the first screen of content. Long item lists scroll inside the body while the subtotal and Checkout stay visible. Mini-cart lines show variant details ("Forest · One size"), a 64px thumbnail, quantity and line total; when the line list is narrower than 20rem the price drops to its own row under the title instead of narrowing the title column. Categories in the full navigation come from the backend and keep the same order as the desktop navigation.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-drawer-width` | `26rem` | Inline size; variants and sizes set it. |
| `--ss-drawer-max-block-size` | `80dvh` (bottom only) | Height cap of the bottom sheet. |
| `--ss-drawer-radius` | `0` (`--ss-radius-card` top corners on bottom) | Corner radius of the drawer edge. |
| `--ss-drawer-safe-area` | `env(safe-area-inset-bottom)` | Bottom padding floor for bottom, cart and filter variants. |
| `--ss-drawer-backdrop` | `color-mix(in srgb, var(--ss-color-text) 55%, transparent)` | Scrim color. |
| `--ss-dialog-padding` | `--ss-component-dialog-padding` | Inner spacing (shared with dialog). |

## Dependencies and adoption

Depends on `dialog` for the shared dialog contract and script conventions, and on `button` for actions. The platform adapter owns cart data, filter state, focus restoration targets and analytics; the reference content is sample data only. A proper mini-cart fetches the cart, keeps the drawer open on quantity errors, reverts optimistic updates and clears cart state after checkout.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1896)
