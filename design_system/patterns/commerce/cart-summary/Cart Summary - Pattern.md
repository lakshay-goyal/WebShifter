---
id: cart-summary
type: pattern
status: reference
version: 0.2.0
---
# Cart summary

Keep line items, totals and next action consistent with authoritative cart data.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/cart-summary-reference.html) · [Composition CSS](reference/cart-summary.css)

## Content and anatomy

Cart lines, subtotal, discounts, shipping/tax explanation, total where known and real checkout destination. Reference contains one fictional line.

## Flow and state ownership

Apply mutations by line key; reconcile server totals; handle pending updates before checkout. The preview is read-only and never starts checkout.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Empty cart, removed variants, quantity caps, discount rejection and stale prices need explicit recovery. Do not calculate taxes through guessed UI formulas.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Amounts are associated with labels and currency. Cart errors preserve context and focus after any line removal.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Cart item](../../../components/commerce/cart-item/Cart%20Item%20-%20Component.md)
- [Price](../../../components/commerce/price/Price%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Stack](../../../layouts/stack/Stack%20-%20Layout.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2574)
