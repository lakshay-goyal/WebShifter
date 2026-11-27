---
id: layered-hero
type: pattern
status: reference
version: 0.5.0
---
# Layered hero

Product cutout layered over a colour field with oversized display type, an optional blob and a sticker.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/layered-hero-reference.html) · [Composition CSS](reference/layered-hero.css)

Expressiveness: **signature** · Industries: beverage, food, beauty, furniture, apparel, dtc · Mood: bold, playful, campaign · Variants: `type-behind-product`, `split-color-field`, `full-bleed-scene`

## Content and anatomy

Section with `data-variant` and `data-tone` (1-4, the theme's feature/on-feature pairs), eyebrow, display title (`.ss-display`, sized by `--ss-display-hero`), description, an inverse pill action plus a secondary link, a product cutout image, an optional inline-SVG blob (`semantic.shape` blob paths) and an optional sticker (`--ss-color-sticker` / `--ss-rotate-sticker`).

Variants:

- `type-behind-product`: the display title and the cutout share one grid cell, so the product overlaps the oversized type (Hush / Eco Fruits style). The heading text stays real text in DOM order before the media.
- `split-color-field`: copy on the main field, product on a second contrasting `data-tone` panel.
- `full-bleed-scene`: a room/lifestyle scene fills the section; copy sits on a solid field panel, never directly on the photograph.

The reference uses `h2` because the demo page owns the `h1`. On a real landing page the layered hero title is the page `h1`.

## Flow and state ownership

Actions navigate to real destinations; the hero owns no state. The sticker is static text, not a control.

## Failure and edge cases

No cutout available: use `split-color-field` with a photographed product, or the baseline hero. Long titles: `.ss-display` balances lines and breaks long words instead of overflowing at 320px; shorten the line rather than lowering the theme scale. Busy photography: keep copy on the panel. Never bake headline text into the image.

## Accessibility and motion

All text sits on a feature/on-feature pair that `tools/validate.py` checks at 4.5:1 in every brand and mode. The blob and decorative SVGs are `aria-hidden`. Image alt describes the product. The product lift on hover runs only under `prefers-reduced-motion: no-preference`; the global reduced-motion rule also removes it. Forced-colors mode adds borders so fields stay distinguishable.

## Kit counterparts

SH: `packages/components/src/patterns/hero.tsx` (split/centered/overlay/minimal/compact layouts) is the nearest shipped counterpart; the LayeredMedia and DisplayHeading primitives the kits team is adding are the intended building blocks. WP: the `hero` component. Neither kit ships these exact variants yet; record a project adapter until they do.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [grid](../../../layouts/grid/Responsive%20Grid%20-%20Layout.md)
- [button](../../../components/actions/button/Button%20-%20Component.md)
- [image](../../../components/content/image/Responsive%20Image%20-%20Component.md)
- [link](../../../components/actions/link/Link%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
