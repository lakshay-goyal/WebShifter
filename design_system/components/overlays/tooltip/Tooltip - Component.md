---
id: tooltip
title: Tooltip
type: component
status: reference
version: 0.4.0
tags: [design-system, overlays]
---
# Tooltip

Offer brief supplemental text for an already named control.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/tooltip-reference.html) · [CSS](reference/tooltip.css) · [Metadata](tooltip.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a short, supplementary explanation attached to a control that already has a visible or accessible name — shipping estimates, fee lines, stock sourcing, why an action is unavailable.

**Avoid:** essential information, form errors, rich content, or touch-only surfaces where hover does not exist; those belong inline or in a dialog.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Standard explanation on a surface | `surface` (default) | Calculated from your delivery address. |
| Higher-emphasis hint over photography or a tinted panel | `contrast` | Ships from the warehouse that has your size. |
| Short hint on a compact icon or summary control | `compact` | Included in the total shown. |

Placement is its own axis: `data-placement="top|bottom|start|end"` on the bubble. `bottom` is the default; `start` and `end` are logical inline positions, so they follow the writing direction. `above`, `below`, `left` and `right` remain accepted aliases.

| Placement | Live anchor | Use when |
| --- | --- | --- |
| `top` | Above the trigger | The control or row sits low in the viewport. |
| `bottom` (default) | Below the trigger | Toolbar, summary and form controls. |
| `start` | Inline-start of the trigger | The trigger is at the inline-end edge of a row. |
| `end` | Inline-end of the trigger | The trigger is at the inline-start edge of a row. |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-tooltip` | Wrapper attribute consumed by the reference script. |
| trigger | The already-named control (`<button>`); the tooltip must never replace its label. |
| `role="tooltip"` + `hidden` | The bubble starts hidden; the script toggles it on hover, focus, Escape and blur. |
| `aria-describedby` | The trigger points at the bubble id so screen readers hear it after the name. |
| `data-variant` / `ss-tooltip--*` | `surface` (default), `contrast`, `compact`. |
| `data-placement` / `ss-tooltip--*` | `top`, `bottom` (default), `start`, `end`. |
| `.ss-tooltip-static` | Gallery-only: keeps a demonstration bubble in the flow with no role; never ship it as the live bubble. |

## Variants, states and behavior

Three surfaces: the default token-driven bubble, a contrast bubble for busy imagery, and a compact bubble for icon controls. The state machine is hidden and visible: the reference script opens on pointer enter or focus, closes on pointer leave, blur or Escape, and resets the dismissed state so refocusing shows the bubble again — the behavior the tooltip check exercises. Escape closes only the bubble, never a parent dialog.

Positioning defaults to a single anchor below the trigger through CSS variables; the platform adapter may replace it with a maintained positioning helper (viewport-edge flipping, arrow) without changing the markup contract. Static gallery bubbles are `aria-hidden` demonstration surfaces.

## Accessibility

Tooltips supplement, never replace, labels. Keep the bubble text to one sentence, avoid interactive content inside it, and never show it on touch-only devices without an alternative access path — pair it with visible helper text or use a disclosure. Escape must close the bubble without closing any parent dialog, and focus never moves into the bubble. Opacity and visibility, not layout shift, are what change; a tooltip is never the only way to find essential information.

## Responsive and content rules

Bubbles cap at 18rem (14rem compact) and 65vw so they never force page overflow at 320px. Long wording belongs in helper text beside the control instead. Triggers keep the shared 3px focus outline and a ≥44px target on coarse pointers.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-tooltip-width` | `18rem` (14rem compact) | Maximum bubble width; still capped at 65vw. |
| `--ss-tooltip-padding` | `--ss-component-tooltip-padding` | Inner spacing. |
| `--ss-tooltip-radius` | `--ss-component-tooltip-border-radius` | Corner radius. |
| `--ss-tooltip-background` | `--ss-component-tooltip-background` | Bubble fill. |
| `--ss-tooltip-color` | `--ss-component-tooltip-color` | Bubble text color. |
| `--ss-tooltip-border-color` | `--ss-color-border` | Bubble border; `contrast` sets it transparent. |
| `--ss-tooltip-shadow` | `--ss-component-tooltip-box-shadow` | Bubble elevation. |
| `--ss-tooltip-font-size` / `--ss-tooltip-line-height` | `--ss-type-small` / `--ss-leading-body` | Bubble typography. |
| `--ss-tooltip-z-index` | `--ss-component-tooltip-z-index` | Stacking above nearby content. |

## Dependencies and adoption

Depends on `button` for the reference trigger. The platform adapter owns content, positioning policy and analytics; initialize the script once per page. Real delivery, fee and stock wording comes from the platform — never present an estimate or warehouse claim the storefront cannot back.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1920)
