---
id: price
title: Price
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Price

Present currency amounts, discounts and pricing context consistently.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/price-reference.html) · [CSS](reference/price.css) · [Metadata](price.component.json)

## Choose this component

**Use:** Products, cart totals and plan pricing.

**Avoid:** Hand-built currency strings or fake crossed-out reference prices.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| amount / currency | Integer minor units or platform money object. |
| compare-at | Only a valid higher reference amount. |
| unit / tax | Explicit wording when relevant. |

## Variants, states and behavior

Regular, sale, range, unavailable and subscription are distinct content states. Reference shows a sale price.

Formatting belongs to the platform money formatter or Intl.NumberFormat with correct currency rules. Do not assume every currency has two decimals.

## Accessibility

Add visible or hidden labels for regular and sale values; strikethrough alone is insufficient.

## Responsive and content rules

Keep currency with amount using formatting-aware spaces. Let ranges wrap logically.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-price-size` | `--ss-type-lead` |
| `sale / comparison` | `--ss-color-text / --ss-color-text-muted` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1938)
