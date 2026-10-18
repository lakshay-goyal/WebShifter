---
id: tooltip
title: Tooltip
type: component
status: reference
version: 0.3.0
tags: [design-system, overlays]
---
# Tooltip

Offer brief supplemental text for an already named control.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/tooltip-reference.html) · [CSS](reference/tooltip.css) · [Metadata](tooltip.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a short, supplementary explanation attached to a control that already has a visible or
accessible name — shipping estimates, fee lines, disabled-state reasons.

**Avoid:** essential information, form errors, rich content, or touch-only surfaces where hover does
not exist; those belong inline or in a dialog.

| Need | Variant |
| --- | --- |
| Standard explanation on a surface | `surface` |
| Higher-emphasis hint over photography | `contrast` |
| Short hint on a compact icon control | `compact` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-tooltip` | Wrapper attribute consumed by the reference script. |
| trigger | The already-named control (`<button>`); the tooltip must never replace its label. |
| `role="tooltip"` + `hidden` | The bubble starts hidden; the script toggles it on hover, focus, Escape and blur. |
| `aria-describedby` | The trigger points at the bubble id so screen readers hear it after the name. |
| `data-variant` / `ss-tooltip--*` | `surface` (default), `contrast`, `compact`. |

## Variants, states and behavior

Three surfaces: the default token-driven bubble, a contrast bubble for busy imagery, and a compact
bubble for icon controls. The reference script opens on pointer enter or focus, closes on pointer
leave, blur or Escape, and resets the dismissed state so refocusing shows it again — the behavior the
tooltip check exercises.

Static gallery bubbles are `aria-hidden` demonstration surfaces; only the canonical tooltip carries
`role="tooltip"`. Positioning is a single below-the-trigger anchor; the platform adapter may replace
it with a maintained positioning helper without changing the markup contract.

## Accessibility

Tooltips supplement, never replace, labels. Keep the bubble text short (one sentence), avoid
interactive content inside it, and never show it on touch-only devices without an alternative
access path. Escape must close the bubble without closing any parent dialog.

## Responsive and content rules

Bubbles cap at 18rem (14rem compact) and 65vw so they never force page overflow at 320px. Long
wording belongs in helper text beside the control instead.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-tooltip-width` | `18rem` | Maximum bubble width. |
| `--ss-tooltip-radius` | `--ss-component-tooltip-border-radius` | Corner radius. |
| `--ss-tooltip-background` | `--ss-component-tooltip-background` | Bubble fill. |
| `--ss-tooltip-color` | `--ss-component-tooltip-color` | Bubble text color. |

## Dependencies and adoption

Depends on `button` for the reference trigger. The platform adapter owns content, positioning policy
and analytics; initialize the script once per page.

[Figma design](https://www.figma.com/design/AExtmMlUIInMerzAK8300z?node-id=5-1920)
