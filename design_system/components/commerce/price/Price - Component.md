---
id: price
title: Price
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
