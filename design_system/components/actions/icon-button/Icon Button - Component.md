---
id: icon-button
title: Icon button
type: component
status: reference
version: 0.5.0
tags: [design-system, actions]
---
# Icon button

Expose a compact action with an explicit accessible name.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/icon-button-reference.html) · [CSS](reference/icon-button.css) · [Metadata](icon-button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a single well-known glyph where the label would crowd the layout — wishlist, quick view, remove, share, gallery controls, header actions.

**Avoid:** unfamiliar glyphs without a visible label; pair those with a tooltip and a real text label instead. Multi-word actions belong to `button`.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Primary compact action on a surface | `solid` | Add to cart (compact) |
| Brand-tinted tile action in cards and lists | `soft` | Save to wishlist |
| Toolbar or secondary control with a visible boundary | `outline` | Gallery zoom in/out |
| Row-level action that stays quiet until hover | `quiet` | More actions, share |
| Action placed directly on photography | `contrast` + `data-shape="circle"` | Quick view |
| Raised control on product media corners | `floating` + `data-shape="circle"` | Wishlist on a product card |
| Destructive row action | `danger` | Remove from cart |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-icon-button--*` | One of the seven appearances above; default `solid`. |
| `data-size` / `ss-icon-button--*` | `xs` 28px, `sm` 40px (44px on touch), `md` 44px default, `lg` 52px. |
| `data-shape` | `square` (default) or `circle` for media overlays and toggles. |
| `aria-label` | Required; name the action, not the icon ("Save to wishlist"). Include state when toggled ("Remove … from wishlist"). |
| icon | Inline SVG 24×24 with `aria-hidden="true"`, sized by `--ss-icon-button-icon-size`. |
| `aria-pressed` | Toggle actions keep the control filled while pressed. |
| `aria-busy="true"` | While the adapter submits (compact add, wishlist sync). |
| badge | `.ss-icon-button-badge` count bubble (header cart, wishlist). Decorative — repeat the count inside the accessible name; hide at 0 and cap at "99+". |

## Variants, states and behavior

Seven appearances share hover, focus-visible, active, disabled, pressed and busy states; sizes and shapes compose freely. Hover and focus change paint only; the icon box never resizes.

Pressed (`aria-pressed="true"`) fills the control with the action color and is the only state change that switches paints — the application owns persistence and must reset the state on failure. The contrast variant keeps ~78% text-color backing so a glyph stays legible over any photography; the floating variant adds the subtle elevation shadow and a pill radius.

## Accessibility

The control is a native `<button>` with `type="button"` and a required `aria-label`; a tooltip may repeat the name for sighted users but never replaces it. Keep the target at least 44px on touch (small sizes bump automatically under `pointer: coarse`). Decorative glyphs stay hidden from assistive technology. Focus-visible uses the shared foundation outline.

## Responsive and content rules

Never shrink below the compact size in touch regions. When actions sit over photography (product media), use the floating circle or contrast variant so legibility survives any image; keep at most two overlay actions per media tile. In dense tables, prefer quiet actions and reveal additional controls on row hover or focus only when they remain keyboard reachable. Cart counts update live in the header — pair the badge with `aria-live="polite"` on the count element in the header composition.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-icon-button-size` | `--ss-control-height` | Square box size. |
| `--ss-icon-button-icon-size` | `1.25rem` | Glyph size independent of the box. |
| `--ss-icon-button-radius` | `--ss-radius-control` | Corner radius (ignored for circles). |
| `--ss-icon-button-background` / `-hover` | `--ss-color-action` | Fill and hover fill; each variant declares its own. |
| `--ss-icon-button-color` / `-hover` | `--ss-color-on-action` | Icon color and hover color. |
| `--ss-icon-button-border-color` | `transparent` | Border for outline, contrast and floating variants; `-border-color-hover` for its hover paint. |
| `--ss-icon-button-shadow` | `none` | Elevation; floating sets `--ss-shadow-subtle`. |

## Dependencies and adoption

Depends on `button` for shared conventions and the `.ss-button-group` row helper. The platform
adapter owns toggled state, optimistic updates and failure recovery.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-56)
