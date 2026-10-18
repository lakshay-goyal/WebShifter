---
id: icon-button
title: Icon button
type: component
status: reference
version: 0.3.0
tags: [design-system, actions]
---
# Icon button

Expose a compact action with an explicit accessible name.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/icon-button-reference.html) · [CSS](reference/icon-button.css) · [Metadata](icon-button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a single well-known glyph where the label would crowd the layout — wishlist, remove, share, gallery controls, header actions.

**Avoid:** unfamiliar glyphs without a visible label; pair those with a tooltip and a real text label instead.

| Need | Variant |
| --- | --- |
| Primary compact action on a surface | `solid` |
| Toolbar or secondary control with a visible boundary | `outline` |
| Row-level action that stays quiet until hover | `quiet` |
| Action floating over media (wishlist, quick view) | `floating` + `data-shape="circle"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-icon-button--*` | `solid` (default), `outline`, `quiet`, `floating`. |
| `data-size` / `ss-icon-button--sm|lg` | `sm` 40px (44px on touch), default 44px, `lg` 52px. |
| `data-shape` | `square` (default) or `circle` for media overlays. |
| `aria-label` | Required; name the action, not the icon ("Save to wishlist"). |
| icon | Inline SVG 24×24 with `aria-hidden="true"`, sized by `em` to follow the button. |
| `aria-pressed` | Toggle actions keep the control filled while pressed. |
| badge | Optional count bubble inside the control (header cart) — styled by the header component. |

## Variants, states and behavior

Four appearances share hover, focus-visible, active, disabled and pressed states. The reference shows
sizes, square and circle shapes, a pressed wishlist toggle and a disabled remove control.

Hover and focus change paint only; the icon box never resizes. Pressed (`aria-pressed="true"`)
fills the control with the action color and is the only state change that switches variant paints —
the application owns persistence and must reset the state on failure.

## Accessibility

The control is a native `<button>` with `type="button"` and a required `aria-label`; a tooltip may
repeat the name for sighted users but never replaces it. Keep the target at least 44px on touch
(the compact size bumps to 44px under `pointer: coarse`). Decorative glyphs stay hidden from
assistive technology. Focus-visible uses the shared foundation outline.

## Responsive and content rules

Never shrink below the compact size in touch regions. When actions sit over photography (product
media), use the floating circle variant so contrast survives any image; keep at most two overlay
actions per media tile. In dense tables, prefer quiet actions and reveal additional controls on
row hover or focus only when they remain keyboard reachable.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-icon-button-size` | `--ss-control-height` | Square box size. |
| `--ss-icon-button-radius` | `--ss-radius-control` | Corner radius (ignored for circles). |
| `--ss-icon-button-background` | `--ss-color-action` | Fill; each variant declares its own. |
| `--ss-icon-button-color` | `--ss-color-on-action` | Icon color. |
| `--ss-icon-button-border-color` | `transparent` | Border for outline and floating variants. |

## Dependencies and adoption

Depends on `button` for shared conventions and the `.ss-button-group` row helper. The platform
adapter owns toggled state, optimistic updates and failure recovery.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-56)
