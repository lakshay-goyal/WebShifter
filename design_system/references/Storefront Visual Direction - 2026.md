# Storefront visual direction — 2026 research

Reviewed 2026-10-20. Public sources only; no authenticated checkout, native app or client analytics were audited. Observations inform the 0.5.0 default theme; they do not establish a universal conversion result.

## What a typical storefront prioritises

| Area | Observed pattern | Decision in this library |
| --- | --- | --- |
| Palette | Product-first UIs keep chrome near-neutral and reserve colour for actions, sale and status. Nike uses ink/white/one grey plus sale red; Allbirds uses a warm cream canvas, white surfaces and rare red. | Warm canvas, white surfaces, near-black text, hairline dividers; green only for actions, links, focus and selected states. Sale red-orange and gold ratings are the other semantic accents. |
| Product cards | Image, name, price, rating average plus review count, sale badge, quick add and optional colour swatches. Images are edge-to-edge; cards often have no visible frame. | Edge-to-edge 4:5 media, neutral studio stage, uppercase sale flag, 36px wishlist, rating + count, price hierarchy and a neutral add-to-cart that turns ink on hover. |
| Product detail | 3–5 images, visible options, availability, price and shipping/return context, then a single prominent add-to-cart. | Two-column gallery and buy box; variant chips and swatches, quantity, primary add-to-cart, secondary buy action, delivery/returns promise and supporting accordions. |
| Collection page | Persistent filter/sort controls, result count, dense grid and pagination. Mobile keeps a compact filter entry point and a two-column grid. | Filter rail on desktop, “Filters & sort” disclosure on mobile, two-column grid at phone widths, pagination and a live result count. |
| Header | Brand, search, account/wishlist/cart and a category row; announcements stay separate from the utility bar. | Container-aware storefront header with pill search, quiet icon cluster, count bubble and centered department row. |
| Typography and geometry | Two families at most, tabular numerals for money, clear hierarchy; controls commonly 8px radius and cards 12–16px. | System UI stack, 600 controls, 8px controls, 12px cards, tabular price numerals, 44px targets. |
| Borders | Light hairlines for cards and dividers; inputs rely on a stronger boundary. | Two tiers: light `--ss-color-border` and 3:1 `--ss-color-border-strong` for controls. |

## Sources

- [Baymard — ecommerce UX best practices](https://baymard.com/learn/ecommerce-ux-best-practices): list items need rating average and count, distinct information hierarchy, prominent add-to-cart.
- [Baymard — product list and filtering](https://baymard.com/blog/current-state-product-list-and-filtering): combine variations, multiple thumbnails, visible result counts.
- [Baymard — product page UX](https://baymard.com/research-articles/current-state-ecommerce-product-page-ux): price, shipping, options and availability must be visible before purchase.
- [NN/g — product page guidelines](https://www.nngroup.com/articles/ecommerce-product-pages/): image, name, price, options, availability and a clear add-to-cart are must-haves.
- [Shopify — ecommerce UX](https://www.shopify.com/blog/ecommerce-ux) and [store design examples](https://www.shopify.com/blog/best-ecommerce-sites): product-first imagery, limited type families and clear mobile hierarchy.
- [Nike design breakdown](https://getdesign.md/design-md/nike/preview): near-monochrome chrome, pill CTAs, sale red as the only non-neutral accent.
- [Allbirds design breakdown](https://design.withfudge.com/share/allbirds.com-design): warm cream canvas, white surfaces, hairline borders, image-first cards.
- [WebAIM contrast](https://webaim.org/articles/contrast/) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/): 4.5:1 text and 3:1 non-text boundaries.

These are public visual observations, not a licence to copy brand assets, photography or proprietary components.
