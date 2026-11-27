---
id: category-carousel
type: pattern
status: reference
version: 0.5.0
---
# Category carousel

A horizontally scrollable rail of colour category tiles with native scrolling and optional previous/next buttons.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/category-carousel-reference.html) · [Composition CSS](reference/category-carousel.css) · [Behaviour script](reference/category-carousel.js)

Expressiveness: **expressive** · Industries: all · Mood: bold, playful, neutral · Variants: `tiles`, `circles`

## Content and anatomy

Section with heading, a hidden-by-default controls group (previous/next buttons with `aria-controls` and visually hidden names), and a `ul` track of tile links. Each tile has a colour field (`data-tone`), a cutout image, a name and an optional count or "Request a quote" line.

Variants (`data-variant`): `tiles` (rounded colour tiles) and `circles` (round colour media with the label on the page surface).

## Flow and state ownership

Native horizontal scrolling with `scroll-snap` is the baseline and works without script. `category-carousel.js` reveals the buttons only when the rail overflows, scrolls by one tile (RTL-aware), disables a button at each end and respects reduced motion. It never autoplays and never moves focus.

## Failure and edge cases

Few categories (no overflow): the buttons stay hidden. Long names wrap inside the tile. Missing imagery: keep the colour tile and name. Do not loop endlessly or hide items behind the controls.

## Accessibility and motion

List semantics with tile links in reading order; keyboard users tab through the links and the browser scrolls them into view. Buttons have accessible names and real `disabled` states. Smooth scrolling only without reduced motion.

## Kit counterparts

SH: `collection-grid.tsx` `rail` variant; WP: `collection-grid` carousel. This reference adds the colour-tile and circle art direction and the control behaviour.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [link](../../../components/actions/link/Link%20-%20Component.md)
- [image](../../../components/content/image/Responsive%20Image%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
