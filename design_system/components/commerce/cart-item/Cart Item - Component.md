---
id: cart-item
title: Cart item
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Cart item

Describe one uniquely identifiable cart line and its available actions.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/cart-item-reference.html) · [CSS](reference/cart-item.css) · [Metadata](cart-item.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Cart pages, drawers and order review.

**Avoid:** Identifying lines only by product ID when variants or properties differ.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| line key | Stable platform cart-line identifier. |
| title / options | Product and selected configuration. |
| quantity / total | Server-confirmed values. |
| remove | Action keyed to the exact cart line. |

## Variants, states and behavior

Normal, updating, failed, removed and unavailable. Reference is a read-only summary; production needs a labelled remove action.

Production mutations reconcile the entire returned cart, handle concurrent updates and announce the outcome. The reference does not mutate a real cart.

## Accessibility

Action names include the product. Keep focus in a sensible location after removing a line.

## Responsive and content rules

Image and details wrap on narrow screens; totals remain associated with the line.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-cart-image-size` | `6rem` |
| `gap / separator` | `--ss-space-4 / --ss-color-border` |

## Dependencies and adoption

`price`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2112)
