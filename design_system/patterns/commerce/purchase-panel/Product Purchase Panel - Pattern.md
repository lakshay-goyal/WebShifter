---
id: purchase-panel
type: pattern
status: reference
version: 0.2.0
---
# Product purchase panel

Combine product selection and quantity into one coherent purchase task.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/purchase-panel-reference.html) · [Composition CSS](reference/purchase-panel.css)

## Content and anatomy

Product title, price, availability, variant picker, quantity, purchase action and status. The complete selected variant is the purchase unit.

## Flow and state ownership

Resolve options into a valid sellable variant; update price/media/stock together; submit once; reconcile the returned cart; announce success or preserve selections on failure. This preview only validates native fields and reports a local selection.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Sold-out, invalid combination, quantity limits, price changes, expired session and network errors require explicit outcomes. Never announce cart success before server confirmation.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Native form validity works; one action submits; status stays near the purchase controls. Test variant changes during an in-flight update in the real integration.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Stack](../../../layouts/stack/Stack%20-%20Layout.md)
- [Price](../../../components/commerce/price/Price%20-%20Component.md)
- [Variant picker](../../../components/commerce/variant-picker/Variant%20Picker%20-%20Component.md)
- [Quantity selector](../../../components/commerce/quantity-selector/Quantity%20Selector%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2290)
