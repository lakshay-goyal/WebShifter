---
id: cart-item
title: Cart item
type: component
status: reference
version: 0.1.0
tags: [design-system, commerce]
---
# Cart item

Describe one uniquely identifiable cart line and its available actions.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/cart-item-reference.html) · [CSS](reference/cart-item.css) · [Metadata](cart-item.component.json)

## Choose this component

**Use:** Cart pages, drawers and order review.

**Avoid:** Identifying lines only by product ID when variants or properties differ.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`price`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
