---
id: beverage
type: archetype
status: reference
version: 0.5.0
---
# Beverage and functional drinks

Loud, flavour-led DTC drinks. Colour per flavour, packaging cutouts and poster-scale type carry the brand.

[Archetype library](../Archetypes%20-%20Library.md) · [Machine contract](archetype.json) · [Preset theme](../../themes/bold-dtc/bold-dtc-light.tokens.json)

## What makes this NOT generic

- Each flavour has its own field colour, sampled from the can or label. There is never one brand colour for everything.
- The pack cutout breaks the display headline. Ingredient cutouts sit at the edges.
- A benefits marquee and wave or drip dividers set the rhythm. Tilted stickers carry real claims.
- For pastel, illustrated brands, swap the preset to [playful-pop](../../themes/playful-pop/playful-pop-light.tokens.json).

## Token preset

`bold-dtc`, with these overrides: `semantic.display.hero` → `{display.2xl}`, one `feature-*` per flavour with on-feature at 4.5:1, `semantic.shape.divider` → wave (drip for juice), `semantic.rotate.sticker` → `{rotate.tilt}`, and the brand's licensed display face.

## Section blueprint

| Page | Section | Uses | Art direction |
| --- | --- | --- | --- |
| home | hero | `layered-hero`, `display-heading`, `sticker`, `button` | Pack over flavour field, type at poster scale |
| home | benefits | `marquee`, `shape-divider` | Verified claims; static unless motion approved |
| home | flavours | `variant-showcase`, `color-block-card` | One card per flavour in its own colour |
| home | bundle | `color-block-card`, `purchase-panel` | Variety pack, subscribe-and-save radio cards |
| home | reviews | `testimonial-set` | Tilted cards, spot illustrations |
| home | footer | `rich-footer`, `shape-divider` | Drip into a black footer, giant wordmark |
| collection | header, grid | `display-heading`, `marquee`, `product-grid`, `color-block-card` | Field colour per tile |
| product | purchase | `media-gallery`, `purchase-panel`, `sticker` | Nutrition facts as a real table |
| product | ingredients | `bespoke:ingredient-orbit`, `list` | Circular callouts with leader lines, plus a list fallback |
| product | more-flavours | `category-carousel`, `color-block-card` | Colour rail |

## Imagery, copy and references

- Imagery: pack cutouts per flavour, hand-held in daylight, ingredient cutouts, pour/splash. Avoid misspelt pack renders and pastel-washing a loud brand.
- Copy: cheeky, punchy, two to four words. Regulated nutrition wording; no unapproved health claims. Illustrative: "Sip better. Live fresher." · "Find your flavour."
- References (re-verify): [Olipop](https://drinkolipop.com) · [Aura Bora](https://aurabora.com) · [Liquid Death](https://liquiddeath.com).
- Kit recipe: `playful-campaign`. Mapping: hero/split, marquee/static, collection_grid/mosaic, campaign/overlay, reviews_section/cards.

## Accessibility

Flavour fields keep 4.5:1 text, so never put white text on light fruit colours. Marquees are pausable and stop under reduced motion. Claim stickers are real text. Nutrition information is an HTML table.
