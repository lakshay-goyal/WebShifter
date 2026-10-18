---
id: product-card
title: Product card
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Product card

Combine a product image, title, price and honest metadata into a browseable item.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/product-card-reference.html) · [CSS](reference/product-card.css) · [Metadata](product-card.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** collection grids, search results, related products, editorial rails and cross-sell strips.

**Avoid:** embedding the full purchase form, nesting actions inside one link, or presenting invented discounts, scores and delivery dates.

| Need | Variant |
| --- | --- |
| Dense collection or search grid | `marketplace` (default) |
| Lookbook or brand story with a 4:5 image | `editorial` |
| Recently viewed, cross-sell or cart rail | `compact` |
| Related-product list with a side image | `horizontal` |
| Product cannot be bought | `data-state="out-of-stock"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-product-card` | Root class on a `card` dependency; the default is the marketplace frame. |
| `.ss-product-card-media` | Relative media box; carries `--ss-product-image-ratio` (default 4 / 3). |
| `.ss-product-card-link` | Image link, removed from the tab order (`tabindex="-1" aria-hidden="true"`) so the title link is the single keyboard destination. |
| `.ss-product-card-badges` | Overlay at the top-start; use the `badge` dependency, for example a solid success “20% off”. |
| `.ss-product-card-wishlist` | Local circular icon button (deliberately **not** the icon-button partition); `aria-pressed` and a save/remove label. |
| `.ss-product-card-title` | Heading with the product link; `h2` in an export, `h3` inside a section. |
| `.ss-product-card-rating` | `role="img"` plus “Rated 4.6 out of 5 from 28 sample reviews”; the local star fill is clipped to a percentage. |
| `.ss-price.ss-product-card-price` | Price dependency with optional compare-at. |
| `.ss-product-card-meta` | Delivery or stock line; keep it honest and non-numeric without a real source. |
| `.ss-product-card-actions` | Quick-add slot using the shared outline button. |
| `data-variant` / `ss-product-card--*` | `marketplace`, `editorial`, `compact`, `horizontal`. |
| `data-state` / `ss-product-card--*` | `default`, `out-of-stock`. |

## Variants, states and behavior

`marketplace` is a bordered card with a 4:3 image, overlay badge, wishlist, title, score, price, delivery meta and full-width quick add. `editorial` drops the border and padding, switches to 4:5 media and a heading-family title. `compact` tightens padding and gap for rails. `horizontal` becomes a two-column grid (6rem media plus body) and stacks to one column below 30rem.

Hover and `focus-within` underline the title and darken the border; nothing is hover-only. The wishlist uses `aria-pressed` with a filled heart for saved and a save/remove label. Out of stock mutes the media, shows a danger badge, renders the price component in its unavailable state and disables quick add while the title link stays usable. Loading is documented but not shipped: the adapter swaps in the `skeleton` component so the card box stays stable (no new dependency is added here).

Quick add reuses the shared outline button (`.ss-button--outline`, `data-size="sm"`); `.ss-product-card-action` only sets the full width. Keep one quick add per card.

## Accessibility

The title is the only keyboard link; the image link is removed from the tab order and hidden from assistive technology so the same destination is not announced twice. The wishlist button has an `aria-label` naming the product and the action, and follows the link in DOM order so keyboard users reach the product first. The rating is a single `role="img"` with a full sentence; the visible stars are `aria-hidden` and the badges are text, not colour. No full-card click listener.

## Responsive and content rules

The card is a grid with `min-inline-size:0` and wrapping text; the horizontal variant collapses below 30rem. Titles stay visible and may wrap without truncation, and badges never cover the product's face — keep one primary chip. Sample prices, scores and delivery estimates are illustrative only and must be replaced with platform data.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-product-image-ratio` | `4 / 3` | Media aspect ratio; `editorial` sets 4 / 5. |
| `--ss-product-media-radius` | `--ss-radius-control` | Media corner radius. |
| `--ss-product-card-padding` | `--ss-component-card-padding` | Inner spacing; `compact` uses `--ss-space-3`, `editorial` uses 0. |
| `--ss-product-card-border-hover` | `--ss-color-text-muted` | Border on hover and focus-within. |
| `--ss-product-card-wishlist-color` | `--ss-color-text-muted` | Wishlist glyph; saved uses the danger tone. |
| `--ss-product-card-star-color` | `--ss-color-action` | Filled rating stars. |
| `--ss-product-card-rating` | `100%` | Filled percentage of the star string. |

## Dependencies and adoption

`card`, `price`, `badge`, `button` (quick add uses `.ss-button--outline`, full width through `.ss-product-card-action`). The wishlist is styled locally to keep the dependency partition intact. The platform adapter owns product data, availability, media, wishlist persistence, quick-add mutation and the authoritative cart state; the reference card is not a purchase form.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2062)
