---
id: product-card
title: Product card
type: component
status: reference
version: 0.5.0
tags: [design-system, commerce]
---
# Product card

Combine a product image, title, price and honest metadata into a browseable item.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/product-card-reference.html) · [CSS](reference/product-card.css) · [Metadata](product-card.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** every place a product is summarised — collection grids, search results, cross-sell rails, lookbooks.

**Avoid:** cluttering a tile: one flag stack, one price line, one primary action. Everything else belongs on the product page.

| Need | Variant | Media ratio | Typical surface |
| --- | --- | --- | --- |
| Default collection grid | `marketplace` | 1:1 | Category and search grids |
| Discount-first tile | `deal` | 1:1 | Sale and campaign pages |
| Dense rails | `compact` | 4:3 | Recently viewed, cross-sell |
| Brand and lookbook tile | `editorial` | 4:5 | Homepage curation |
| Imagery-first tile | `overlay` | 4:5 | POD galleries, fashion |
| Search result row | `horizontal` | 4:3 | Search, related products |
| Cross-sell line | `mini` | 1:1 | Cart drawer, bundles |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-product-card--*` | One of the seven frames above; default `marketplace`. |
| `.ss-product-card-media` | Media box; `--ss-product-image-ratio` (default 4:3, overridden per variant) keeps tiles aligned. |
| `.ss-product-card-badges` | Flag stack (top-start). Priority: out-of-stock → sale → new → low stock; two visible maximum. |
| `.ss-product-card-wishlist` | Toggle with `aria-pressed`; the adapter persists the save. Keep `aria-label` action wording. |
| `.ss-product-card-quick` | Hover/focus quick action row (pointer devices) that is always reachable by keyboard. |
| `.ss-product-card-title` | Clamped to `--ss-product-card-title-lines` (default 2) with reserved height so rows do not jump. |
| `.ss-product-card-rating` | Stars plus numeric score (`role="img"` label carries the sentence). |
| `.ss-product-card-price` | A `price` composition; `ss-price--compact` on cards, `ss-price--deal` for the deal frame. |
| `.ss-product-card-delivery` / `.ss-product-card-stock` | Honest delivery estimate and stock lines. |
| `.ss-product-card-actions` | One primary CTA; out-of-stock swaps Add-to-cart for Notify-me. |
| `data-state="out-of-stock"` | Muted media, unavailable price, disabled add — the title link still works. |

## Variants, states and behavior

Hover and focus-within change paint only (border, underline, media zoom via transform) and never the layout; the grid stays stable because the title reserves two lines. Hover-only affordances (quick view) are disabled entirely on non-hover pointers and stay reachable via keyboard focus on all devices.

The add-to-cart CTA reuses the `button` component and may show busy and transient success states; the wishlist toggle follows `icon-button` conventions. Low-stock and countdown wording is data-driven — only show "Only 3 left" when inventory says so.

## Accessibility

The media link is decorative (`tabindex="-1"` + `aria-hidden="true"`) so the title link is the single, meaningful destination. Wishlist and quick view are real buttons with names that include the product ("Save Everyday canvas tote"). Rating exposes one sentence through `role="img"`; inner stars are decorative. Keep the whole tile operable by keyboard: title, wishlist, quick view and CTA all reachable in a logical order.

## Responsive and content rules

Tiles must survive 320px: clamp titles, wrap price parts, hide the delivery line first when space runs out in dense rails. Grids use `minmax(min(14rem,100%),1fr)`-style columns so cards never overflow. Locale-length titles and prices are the acceptance case; keep "sample" wording in demos and never fake scarcity.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-product-image-ratio` | `4 / 5` | Media aspect ratio. |
| `--ss-product-card-padding` / `-gap` | `0` / `--ss-space-2` | Frame density; the media runs edge-to-edge by default. |
| `--ss-product-card-body-padding` | `--ss-space-3 var(--ss-space-1) 0` | Body inset under the media. |
| `--ss-product-card-title-size` / `-weight` / `-lines` | `.875rem` / medium / 2 | Title typography and clamp. |
| `--ss-product-card-zoom` | `1.035` | Hover media zoom factor. |
| `--ss-product-card-wishlist-size` | `2.25rem` | Wishlist hit area. |
| `--ss-product-card-star-color` / `-star-empty-color` | rating-star / border-strong | Rating star inks. |
| `--ss-product-card-delivery-color` / `-stock-color` | text-muted / warning | Meta line inks. |
| `--ss-product-card-border-hover` | `--ss-color-text-muted` | Documented hover/focus border hook. |
| `--ss-product-media-radius` | `--ss-radius-card` | Media corner radius. |
| `--ss-product-media-radius` | `--ss-card-radius` | Media corner radius. |

## Dependencies and adoption

Depends on `card` (frame), `price`, `badge` and `button`. The adapter owns product data, inventory, reviews, wishlist persistence, quick-view dialog wiring and the add-to-cart form. Wrap add-to-cart in a real `form method="post"` for agent-operable stores.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2062)
