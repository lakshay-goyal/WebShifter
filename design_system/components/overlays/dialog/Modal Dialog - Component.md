---
id: dialog
title: Modal dialog
type: component
status: reference
version: 0.3.0
tags: [design-system, overlays]
---
# Modal dialog

Ask for a bounded decision or focused task above the current page.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/dialog-reference.html) · [CSS](reference/dialog.css) · [Metadata](dialog.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** confirmations (remove, cancel), size guides, delivery details, address selection — decisions that must resolve before the task continues.

**Avoid:** information that can live in the page flow; long multi-step flows that belong to a page or drawer.

| Need | Variant |
| --- | --- |
| General information and mild confirmations | `standard` |
| Destructive confirmation with an explicit action | `compact` |
| Size guides, spec tables and reference content | `wide` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-dialog--*` | `standard` (default), `compact`, `wide`. |
| `data-open-dialog="<dialog-id>"` | Trigger attribute consumed by the reference script; the adapter may replace it with native `showModal()` calls. |
| `data-close-dialog` | Any control inside the dialog that closes it. |
| `.ss-dialog-header` / `-title` / `-description` / `-body` / `-footer` | Slot classes; title is the dialog's accessible name via `aria-labelledby`. |
| `.ss-dialog-close` | Icon close control with an `aria-label`; optional when a Cancel action exists. |

## Variants, states and behavior

The native `<dialog>` element provides the top layer, backdrop, focus trap, Escape dismissal and
focus return to the trigger. Opening fades and lifts the surface with CSS transitions that collapse
under `prefers-reduced-motion`. The backdrop scrim is token-driven via `--ss-dialog-backdrop` and
applies to the dialog's `::backdrop` pseudo-element.

Static `.ss-dialog-preview` surfaces in the reference demonstrate the three widths without duplicating
interactive dialogs. Footer order is Cancel first, affirmative second; destructive confirmations use
the danger button variant and explicit copy.

## Accessibility

Native `<dialog>` plus `showModal()` gives correct role, focus containment and Escape handling; keep
one `autofocus` or first-focusable control inside. Every dialog needs `aria-labelledby` pointing at
its title; add `aria-describedby` when the description completes the name. Do not open dialogs on
first paint. The platform adapter owns scroll locking policy and re-opening after validation errors.

## Responsive and content rules

Widths clamp to `calc(100% - 2rem)` so compact screens keep a margin. Long content scrolls inside
the dialog rather than the page. Keep titles short, descriptions to one sentence and footers to at
most two actions; on very narrow screens buttons wrap without reordering.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-dialog-width` | `--ss-overlay-width` | Maximum inline size. |
| `--ss-dialog-radius` | `--ss-component-dialog-border-radius` | Corner radius. |
| `--ss-dialog-padding` | `--ss-component-dialog-padding` | Inner spacing. |
| `--ss-dialog-backdrop` | `rgb(0 0 0 / .55)` | Scrim color. |

## Dependencies and adoption

Depends on `button` for actions. The reference script (`dialog.js`) is a minimal `showModal()` bridge;
adapt lifecycle, return-focus policy and analytics in the project runtime and initialize once.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1870)
