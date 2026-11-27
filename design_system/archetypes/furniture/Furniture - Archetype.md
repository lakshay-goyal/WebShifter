---
id: furniture
type: archetype
status: reference
version: 0.5.0
---
# Furniture and office seating

Considered, high-ticket furniture with an office-seating focus. Buyers judge material, proportion, fit and trust. Many also buy in bulk for an office. Office-seating brands, such as the first agency client, need a retail path and a B2B fit-out path on the same site.

[Archetype library](../Archetypes%20-%20Library.md) · [Machine contract](archetype.json) · [Preset theme](../../themes/furniture-warm/furniture-warm-light.tokens.json) · [Product page recipe](../../templates/product-page/Product%20Detail%20Page%20-%20Page%20Recipe.md)

## What makes this NOT generic

- **Room scale.** The hero chair sits in a believable room or as a cutout over a warm colour field. The chair or collection name is set in display type at `display.xl` and partly hidden behind the chair back. The h1 size cap does not apply to display roles.
- **Materials you can almost touch.** Finish swatches use macro photography, and choosing a swatch swaps the product image.
- **Fit before purchase.** Every PDP has a dimension diagram (an SVG line drawing) plus a data table with the same values.
- **Two audiences, visibly.** The office fit-out quote appears on the home page, the collection pages and every PDP. Its espresso band is the only dark band on the page.
- **Calm motion.** No bouncy easing on a high-ticket purchase path.

If the result looks like the boilerplate with a new brand colour, the archetype was not applied. That was the first furniture client's failure mode.

## Token preset

Start from `furniture-warm`: linen canvas, espresso ink, oak/sage/terracotta feature fields, serif display stack, curve dividers, fine grain, calm motion. Make these overrides in the project theme:

| Token | Override |
| --- | --- |
| `semantic.display.hero` | `{display.xl}`: product or room headline at room scale |
| `semantic.font.display` | The client's licensed display face (serif or tight grotesk) |
| `semantic.color.feature-1` | Sampled from real upholstery or wood photography; keep on-feature at 4.5:1 |
| `semantic.color.feature-2` | Deep espresso or graphite for specification and fit-out bands |
| `semantic.color.action` | The brand hue at 4.5:1 on surface |
| `semantic.shape.divider` | `curve` on home and lookbook; none on PDP specification bands |
| `semantic.texture.grain` | `{texture.grain.subtle}` on fields behind cutouts only |
| `semantic.motion.personality` | `{motion.personality.calm}` |

## Section blueprint

### Home

| # | Section | Uses | Art direction |
| --- | --- | --- | --- |
| 1 | room-hero | `layered-hero`, `display-heading`, `image`, `button` | Chair cutout over feature-1 field, display type behind the chair back; actions: shop, request fit-out quote |
| 2 | benefits-ribbon | `marquee` | Static espresso band: warranty, trial, delivery/assembly (verified only) |
| 3 | shop-by-need | `category-carousel`, `color-block-card` | Executive / task / ergonomic / lounge / desks; cutouts break the card top edge |
| 4 | material-story | `variant-showcase`, `image` | Macro swatch discs; selecting swaps the hero chair image |
| 5 | ergonomics | `bespoke:feature-callouts` | Numbered hairline callouts; numbered list on mobile |
| 6 | shop-the-room | `bespoke:shop-the-room`, `product-card` | Full-bleed room, hotspots, curve divider out |
| 7 | fit-out | `color-block-card`, `button`, `stat` | Espresso band, linen display type, real proof numbers only |
| 8 | reviews | `testimonial-set`, `rating` | Genuine reviews with sitting-hours context, or omit |
| 9 | trust-delivery | `delivery-promise`, `trust-signals` | Delivery, assembly, warranty, trial in one row |
| 10 | showroom | `bespoke:showroom-visit` | Only when a real showroom exists |
| 11 | footer | `rich-footer`, `shape-divider` | Curve into an espresso footer with an oversized wordmark |

### Collection

| Section | Uses | Notes |
| --- | --- | --- |
| collection-hero | `display-heading`, `image` | display.l over a silhouette crop |
| filters | `collection-filters` | Price, material, finish swatches, adjustability, max user weight, delivery time |
| grid | `product-grid`, `product-card`, `color-block-card` | Cutouts on tinted tiles with a shared floor line; every 8th tile can be an editorial card |
| fit-out-strip | `color-block-card`, `button` | Bulk pricing strip after row two |

### Product (PDP)

| Section | Uses | Notes |
| --- | --- | --- |
| gallery-purchase | `media-gallery`, `purchase-panel`, `variant-picker`, `price`, `delivery-promise` | Swatches swap the gallery; "Request a bulk quote" is a visible secondary action |
| configurator | `bespoke:configurator` | Only for configurable products (contract below) |
| ergonomic-callouts | `bespoke:feature-callouts`, `image` | Product-specific verified values |
| dimensions | `bespoke:dimension-diagram`, `table` | Contract below |
| materials | `variant-showcase`, `accordion` | Composition, care, verified certifications |
| shop-the-room | `bespoke:shop-the-room`, `product-card` | Rooms where this product appears |
| reviews | `testimonial-set`, `rating` | Provider data or omit |
| faq | `faq` | Assembly, warranty, returns, delivery |

### Lookbook and B2B quote

| Page | Section | Uses |
| --- | --- | --- |
| lookbook | lookbook-hero | `display-heading`, `image`, `shape-divider` |
| lookbook | rooms | `bespoke:shop-the-room`, `product-card`, `scroll-reveal` |
| b2b-quote | quote-intro | `display-heading`, `stat`, `image` |
| b2b-quote | quote-form | `form-validation`, `field`, `text-input`, `select`, `textarea`, `button` |

## Bespoke section contracts

**Dimension diagram (`bespoke:dimension-diagram`).** Inline SVG front and side elevations drawn in `illustration-ink` at the hairline stroke, with labelled dimension arrows: seat height range, overall height, width, depth, seat depth, armrest height. Values come from product data, in the market's units (cm, plus inches when needed). An HTML [data table](../../components/content/table/Data%20Table%20-%20Component.md) with identical values follows and is the source of truth. The SVG has a short `<title>`, or is `aria-hidden` when the table sits directly next to it. The table includes max user weight.

**Shop the room (`bespoke:shop-the-room`).** A room photo with 2–5 hotspot `<button>`s. Each button is named with the product name and price and opens a small card linking to the PDP. A visible product list repeats the hotspots in the same DOM order. Hotspots are positioned by percentage and stay at least 44px.

**Configurator (`bespoke:configurator`).** It may be app-provided. Inputs are option groups (base, arms, headrest, upholstery, colour) from the catalogue or app. Each group is a labelled radio group or select, and unavailable combinations are disabled with a reason. Price updates come from the platform, never computed client-side alone, and are announced in a polite live region. A text summary of the selections sits next to the preview. Add-to-cart passes the resolved variant or line-item properties. Without JavaScript, it falls back to the standard [variant picker](../../components/commerce/variant-picker/Variant%20Picker%20-%20Component.md).

**Feature callouts (`bespoke:feature-callouts`).** 3–6 numbered dots on one product angle, with a hairline leader to a short caption. The ordered list underneath carries the same numbers and verified values.

**Fit-out quote form.** Fields: company, contact name, email, phone, seats/workstations, product interest, timeline, delivery city, an optional floor-plan upload and consent. Validation follows [form validation](../../patterns/forms/form-validation/Form%20Validation%20-%20Pattern.md). Submissions go to the client's real CRM or email provider. Never fake a success message.

## Imagery brief

Real chairs in real rooms: daylight, warm materials, believable scale. Also clean transparent cutouts of every chair in every finish, for layered heroes and colour-block cards.

- Shots: front, back, side and three-quarter cutouts per finish. Macros of upholstery, mesh, stitching, base and mechanism. Rooms: home office, executive cabin, open-plan, boardroom. Hands using adjustment levers. Clean front and side elevations to trace for the dimension diagram.
- Avoid: stock smiling office workers, AI images that alter real product geometry, display type over busy photos without a solid band, white-box shots as the only imagery.

## Copy tone

Assured and specific, like a knowledgeable showroom consultant. Use concrete numbers over adjectives and material vocabulary. Keep the retail voice warm and the B2B voice precise. State only verified specs, warranty terms and certifications. Sample headlines (illustrative only): "Sit for eight hours. Feel like two." · "Built for the long meeting." · "Furnish the whole floor, one quote."

## References

Re-crawl and verify before citing. Never copy assets, copy or layouts.

- [Herman Miller](https://www.hermanmiller.com): ergonomic storytelling and finish selectors on calm fields.
- [Steelcase](https://www.steelcase.com): workplace/fit-out narrative next to retail.
- [Branch](https://www.branchfurniture.com): DTC office furniture with a clear teams/bulk path and warm colour blocks.

## Kit mapping

Recipe `restrained-editorial`: room-hero → hero/split, benefits-ribbon → marquee/static, shop-by-need → collection_grid/rail, material-story → product_spotlight/editorial, fit-out → campaign/split, reviews → reviews_section/cards. Ergonomics, shop-the-room, trust-delivery, showroom and footer have no kit family yet (`null` in [archetype.json](archetype.json)).

## Accessibility

- The dimension table is required; the drawing alone is not accessible.
- Hotspots are buttons with names, in the same order as the product list.
- Swatches show finish names as text, with a 3:1 boundary.
- Configurator price changes are announced in a polite live region.
- Display type over photography sits on a solid band.
- Quote form errors are linked with `aria-describedby`.
