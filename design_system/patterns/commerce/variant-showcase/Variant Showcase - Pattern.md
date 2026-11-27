---
id: variant-showcase
type: pattern
status: reference
version: 0.5.0
---
# Variant showcase

Flavour, colourway or material showcase where every variant owns a colour field, cutout, name, claim and pill link.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/variant-showcase-reference.html) · [Composition CSS](reference/variant-showcase.css)

Expressiveness: **signature** · Industries: beverage, food, beauty, furniture, apparel · Mood: bold, playful, warm · Variants: `grid`, `alternating-bands`, `swatch-tabs`

## Content and anatomy

Section heading in the display role, then one of three variants (`data-variant`):

- `grid`: cutouts on a radial glow of each variant's colour with a pill link in that colour (Eco Fruits style).
- `alternating-bands`: one full colour band per variant, media alternating sides on wide screens (Gulp / material story style).
- `swatch-tabs`: a native radio `fieldset` of colour swatches; CSS `:has()` shows the matching panel, so it works without script. Panels sit in a polite live region.

Each variant uses a `data-tone` feature/on-feature pair.

## Flow and state ownership

Links go to the variant's product or filtered collection. In `swatch-tabs` the radio choice is presentation state only; to change a purchasable variant use the purchase panel / variant picker instead. The tabs contract (`components/navigation/tabs`) is the alternative when panels hold long content and you accept the script dependency.

## Failure and edge cases

More than four variants: theme colours repeat; extend the project palette with more contrast-checked pairs rather than inventing ad-hoc colours. Missing cutouts: use square product photos inside the field. Names longer than one line wrap.

## Accessibility and motion

Every link names its variant (visually hidden text where the visible label is generic). Swatches are real radios with a visible label, a checked state that is not colour-only (bold label and border) and a focus ring. Decorative glows and icons are hidden from assistive technology. Motion is limited to a hover lift without reduced motion.

## Kit counterparts

SH/WP: no direct shipped counterpart; compose from product-grid or collection-grid data plus this layout. Record it as a project section until a kit component exists.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [link](../../../components/actions/link/Link%20-%20Component.md)
- [image](../../../components/content/image/Responsive%20Image%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
