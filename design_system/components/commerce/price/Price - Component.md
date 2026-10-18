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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Products, cart totals and plan pricing.

**Avoid:** Hand-built currency strings or fake crossed-out reference prices.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1938)
