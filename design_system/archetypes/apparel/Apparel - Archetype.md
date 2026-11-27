---
id: apparel
type: archetype
status: reference
version: 0.5.0
---
# Apparel and fashion

Campaign-led fashion and streetwear: full-bleed editorial imagery, oversized display type that interacts with the subject, drop ribbons, lookbooks and fast new-arrival rails.

[Archetype library](../Archetypes%20-%20Library.md) · [Machine contract](archetype.json) · [Preset theme](../../themes/editorial/Editorial%20-%20Theme.md)

## What makes this NOT generic

- One strong campaign image with display type behind or across the subject. No auto-rotating carousel.
- Lookbook pacing: an asymmetric mosaic with a giant wordmark, and looks linked to products.
- Tight-tracked display type at `display.2xl`. Radius by sub-genre: none for luxury, generous for streetwear.
- Streetwear brands can start from [bold-dtc](../../themes/bold-dtc/bold-dtc-light.tokens.json).

## Token preset

`editorial`, with these overrides: the licensed display face, `semantic.display.hero` → `{display.2xl}`, `semantic.display.tracking` → `{display-tracking.tight}`, `semantic.radius.feature` by sub-genre, and `semantic.motion.personality` → `{motion.personality.snappy}`.

## Section blueprint

| Page | Section | Uses | Art direction |
| --- | --- | --- | --- |
| home | campaign-hero | `layered-hero`, `display-heading`, `button` | Type behind or across the model or product |
| home | drop-ribbon | `marquee` | Thin high-contrast band, verified messages |
| home | new-arrivals | `category-carousel`, `product-card` | Tall portrait cards in a feature-colour panel |
| home | lookbook | `bespoke:shop-the-look`, `image`, `scroll-reveal` | Asymmetric mosaic and hotspots |
| home | footer | `rich-footer` | Giant wordmark |
| collection | header, grid | `display-heading`, `image`, `collection-filters`, `product-grid`, `product-card` | 4:5 media, alternate image on hover and focus |
| product | purchase | `media-gallery`, `purchase-panel`, `variant-picker` | Stacked gallery, sticky panel, stock per size |
| product | size-guide | `dialog`, `table` | Real measurement table with a units toggle |
| product | complete-the-look | `category-carousel`, `product-card` | Rail |

## Imagery, copy and references

- Imagery: a campaign hero with a point of view, on-model front and back, flat-lay, fabric and hardware detail, and cutouts for layered heroes. Avoid inconsistent crops and AI models.
- Copy: confident and minimal. Fabric composition and fit stated plainly. Illustrative: "Design your choice." · "The autumn drop."
- References (re-verify): [Pangaia](https://pangaia.com) · [Aimé Leon Dore](https://www.aimeleondore.com).
- Kit recipe: `fashion-story`. Mapping: hero/overlay, marquee/static, product_spotlight/editorial, editorial_story/editorial.

## Accessibility

Size availability is given as text. Display type over photography sits on a solid band. Hover-only alternate images can also be reached by keyboard.
