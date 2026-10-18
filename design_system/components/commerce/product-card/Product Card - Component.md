---
id: product-card
title: Product card
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Product card

Combine a product image, title, price and honest metadata into a browseable item.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/product-card-reference.html) · [CSS](reference/product-card.css) · [Metadata](product-card.component.json)

## Choose this component

**Use:** Collections, related products and search results.

**Avoid:** Embedding the entire purchase form or nesting multiple actions inside one link.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| title / URL | Real product title and destination. |
| media | Approved image with intrinsic dimensions. |
| price / availability | Live platform data. |
| badge | Optional truthful label. |

## Variants, states and behavior

Available, sale, sold-out, no-image and loading. Reference demonstrates available; add-to-cart is intentionally handled by the purchase panel.

Image and title share one link. Price and badge remain separate readable content; no full-card click listener.

## Accessibility

Use a contextual heading level and meaningful link name. Empty image alt avoids repeating the adjacent linked title in this sample.

## Responsive and content rules

Cards can occupy one or many grid columns. Keep product titles visible and avoid image-dependent layout shifts.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-product-image-ratio` | `4 / 3` |
| `padding / radius` | `Shared card tokens` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`card`, `price`, `badge`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2062)
