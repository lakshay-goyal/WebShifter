---
id: product-card
title: Product card
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`card`, `price`, `badge`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
