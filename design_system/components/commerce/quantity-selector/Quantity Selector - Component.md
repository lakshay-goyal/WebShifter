---
id: quantity-selector
title: Quantity selector
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Quantity selector

Choose a valid purchase quantity without losing exact numeric entry.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/quantity-selector-reference.html) · [CSS](reference/quantity-selector.css) · [Metadata](quantity-selector.component.json)

## Choose this component

**Use:** Product purchase panels and cart lines.

**Avoid:** Applying inventory authority in browser-only code.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| min / max / step | Server-confirmed limits; default 1/10/1 in sample. |
| value | Valid quantity; revalidate at purchase. |
| name | Required cart-line or product field key. |

## Variants, states and behavior

Default, minimum, maximum, invalid, unavailable and updating. Minus/plus disable at bounds.

Native numeric entry and labelled step buttons. Reference does not coerce empty input into a purchase; it reports invalid values before stepping.

## Accessibility

Visible quantity label and named increment controls. Multiple instances need unique IDs and product-specific names.

## Responsive and content rules

Keep touch targets usable and input wide enough for actual limits. Preserve invalid typed input until the user corrects it.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-quantity-width` | `5rem` |
| `gap` | `--ss-space-2` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`field`, `button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [quantity-selector.js](reference/quantity-selector.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1964)
