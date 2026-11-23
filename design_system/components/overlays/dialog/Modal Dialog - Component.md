---
id: dialog
title: Modal dialog
type: component
status: reference
version: 0.5.0
tags: [design-system, overlays]
---
# Modal dialog

Ask for a bounded decision or focused task above the current page.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/dialog-reference.html) · [CSS](reference/dialog.css) · [Metadata](dialog.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** confirmations (remove, cancel), quick view of a product, mobile order summaries, size guides and delivery details — decisions that must resolve before the task continues.

**Avoid:** information that can live in the page flow; long multi-step flows that belong to a page or drawer; marketing popups, whose frequency is an adapter policy.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| General information and mild confirmations | `standard` (default) | Delivery information, Track order |
| Short single-purpose task at a tighter width | `compact` | Select a delivery option |
| Destructive confirmation with an explicit action | `confirm` | Remove this item? |
| Product image beside a purchase summary | `media` | Quick view: Everyday canvas tote |
| Size guides, spec tables, reference content | `wide` | Size guide, Returns policy |

Width is independent of the appearance: `data-size="sm|md|lg"` sets 26rem, the 34rem default and 46rem respectively (`small`, `medium` and `large` remain accepted aliases). `compact` and `confirm` also tighten padding; `media` removes it so the image reaches the rounded edge. A size overrides the preset width; the appearance keeps its own padding and layout.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-dialog--*` | One of the five appearances above; default is `standard`. |
| `data-size` / `ss-dialog--*` | `sm` 26rem, `md` 34rem (default), `lg` 46rem; alias names `small`, `medium`, `large`. |
| `data-open-dialog="<dialog-id>"` | Trigger attribute consumed by the reference script; the adapter may replace it with native `showModal()` calls. |
| `data-close-dialog` | Any control inside the dialog that closes it; the reference script wires every match. |
| `.ss-dialog-header` / `-title` / `-description` / `-body` / `-footer` | Slot classes; the title is the dialog's accessible name via `aria-labelledby`. |
| `.ss-dialog-eyebrow` | Optional overline above the title (Quick view, Step 2). |
| `.ss-dialog-icon` | Optional round badge for confirmations; color via `--ss-dialog-icon-color`, size via `--ss-dialog-icon-size`. |
| `.ss-dialog-price` / `.ss-dialog-meta` | Purchase summary lines used by quick view and order summaries; `del` shows a real compare-at price only. |
| `.ss-dialog-media` / `-media-visual` / `-media-content` | Media layout: image column beside the summary column; stacks image on top below 40rem. |
| `.ss-dialog-close` | Icon close control with an `aria-label`; optional when a Cancel action exists. |

## Variants, states and behavior

The native `<dialog>` element provides the top layer, the `::backdrop` scrim, focus containment, Escape dismissal and focus return to the trigger. Opening fades and lifts the surface with CSS transitions that collapse under `prefers-reduced-motion`. The surface centers itself with automatic margins, so ancestor spacing rules cannot pin it to the top edge. The scrim mixes the text color into transparency through `--ss-dialog-backdrop`, so it follows the active theme in both modes.

States are open and closed, driven by the platform. `media` lays the image beside the summary from 40rem and stacks it above below that width; the body scrolls inside the surface once content passes `--ss-dialog-max-block-size`. Long bodies, titles and footers stay inside the dialog; the page underneath keeps its scroll position. Static `.ss-dialog-preview` surfaces in the reference demonstrate appearances and sizes without duplicating interactive dialogs.

Footer order is Cancel first, affirmative second; destructive confirmations use the danger button variant and copy that names the object ("Remove this item?"). Below 30rem footer actions stretch to full width in the same order.

## Accessibility

Native `<dialog>` plus `showModal()` gives the correct `role="dialog"`, moves focus inside on open, keeps Tab inside the top layer, closes on Escape and returns focus to the invoking control when the reference script runs. Keep one `autofocus` control or let the first focusable element take focus. Every dialog needs `aria-labelledby` pointing at its title; add `aria-describedby` when the description completes the name, and never rely on the backdrop alone for dismissal. Do not open dialogs on first paint, and return focus to the exact trigger after save or discard. The platform adapter owns scroll locking, re-opening after validation errors and popup frequency.

## Responsive and content rules

Widths clamp to `calc(100% - 2rem)` so compact screens keep a margin, and the surface caps at `calc(100dvh - 2rem)`. Quick view keeps the purchase summary reachable without scrolling on a phone; spec tables and size guides move to `wide` on desktop and a page or accordion on mobile. Keep titles short, descriptions to one sentence, bodies to the shortest useful text and footers to at most two actions; actions keep a ≥44px target.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-dialog-width` | `--ss-overlay-width` (34rem) | Maximum inline size; variants and sizes set it. |
| `--ss-dialog-max-block-size` | `calc(100dvh - 2rem)` | Height cap before the body scrolls. |
| `--ss-dialog-radius` | `--ss-component-dialog-border-radius` | Corner radius; the media visual copies it. |
| `--ss-dialog-padding` | `--ss-component-dialog-padding` | Inner spacing; `compact`, `confirm` and `media` override it. |
| `--ss-dialog-media-padding` | `--ss-component-dialog-padding` | Inner spacing of the media summary column. |
| `--ss-dialog-icon-size` | `2.5rem` | Round badge diameter. |
| `--ss-dialog-icon-color` | `--ss-color-danger` | Badge ink; the wash is mixed from it. |
| `--ss-dialog-backdrop` | `color-mix(in srgb, var(--ss-color-text) 55%, transparent)` | Scrim color. |

## Dependencies and adoption

Depends on `button` for actions. The reference script (`dialog.js`) is a minimal `showModal()` bridge that also returns focus to the trigger; adapt lifecycle, scroll locking, return-focus policy and analytics in the project runtime and initialize once. Real product data, stock and compare-at prices come from the platform; the reference content is illustrative.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1870)
