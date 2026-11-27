---
id: beauty
type: archetype
status: reference
version: 0.5.0
---
# Beauty and skincare

Soft, tactile beauty and skincare: glossy cutouts on tinted fields, texture swatches, routines, ingredient education and shade finders, with calm, premium motion.

[Archetype library](../Archetypes%20-%20Library.md) · [Machine contract](archetype.json) · [Preset theme](../../themes/playful-pop/playful-pop-light.tokens.json)

## What makes this NOT generic

- Product tints become fields, and texture smears and drops sit behind the packs.
- Shopping by routine and concern, not only by category.
- A soft serif or rounded display face, calm easing, curve dividers and blob shapes behind the hero pack.
- For clinical or luxury brands, start from [editorial](../../themes/editorial/Editorial%20-%20Theme.md) instead.

## Token preset

`playful-pop`, with these overrides: `semantic.font.display` → `{family.display-serif}` or the licensed face, `semantic.display.weight` → `{weight.normal}`, `semantic.motion.personality` → `{motion.personality.calm}`, `semantic.motion.ease` → `{ease.calm}`, `feature-1` sampled from packaging, `semantic.shape.divider` → curve.

## Section blueprint

| Page | Section | Uses | Art direction |
| --- | --- | --- | --- |
| home | hero | `layered-hero`, `display-heading`, `blob`, `button` | Glossy cutout overlapping a soft blob |
| home | categories | `category-carousel`, `color-block-card` | One tint per concern |
| home | routine | `bespoke:routine-builder`, `product-card` | Numbered steps; add the routine to cart |
| home | ingredients | `feature-grid`, `image` | Macro texture tiles, verified benefits |
| home | reviews | `testimonial-set`, `rating` | Skin-type context, no unsubstantiated before/after |
| home | footer | `rich-footer` | Tinted footer, wordmark |
| collection | header, grid | `display-heading`, `collection-filters`, `product-grid` | Filter by concern, skin type, ingredient |
| product | purchase | `media-gallery`, `purchase-panel`, `variant-picker` | Texture tile in the gallery |
| product | shade-finder | `bespoke:shade-finder` | Named swatch grid (cosmetics only) |
| product | how-to-use | `list`, `accordion` | Steps and the full INCI list as text |

## Imagery, copy and references

- Imagery: pack cutouts, texture macros, application on real and diverse skin. Avoid retouched "results", clinical stock and AI faces.
- Copy: warm and knowledgeable, with compliant claim wording. Illustrative: "Skin, but softer." · "Your three-step morning."
- References (re-verify): [Rhode](https://www.rhodeskin.com) · [Glossier](https://www.glossier.com).
- Kit recipe: `restrained-editorial`. Mapping: hero/split, collection_grid/rail, editorial_story/alternating, reviews_section/summary.

## Accessibility

Shade swatches carry their names as text. Ingredient lists are real, selectable text. Tinted fields keep 4.5:1 body text.
