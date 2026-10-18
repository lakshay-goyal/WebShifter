---
id: pricing-comparison
type: pattern
status: reference
version: 0.2.0
---
# Pricing comparison

Compare genuine offers with explicit terms and consistent actions.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/pricing-comparison-reference.html) · [Composition CSS](reference/pricing-comparison.css)

## Content and anatomy

Named offers, price/currency and billing period, included capabilities, exclusions and action. Reference amounts are fictional sample plans, not agency pricing.

## Flow and state ownership

The chosen offer passes an explicit plan identifier into a real checkout or enquiry route. Never imply that clicking the preview starts a paid plan.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Unavailable offers need explicit wording. Distinguish monthly rate from annual billed total; show mandatory fees where applicable.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Offers compare the same concepts in the same order. The highlighted option still has ordinary readable contrast.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Responsive grid](../../../layouts/grid/Responsive%20Grid%20-%20Layout.md)
- [Card](../../../components/content/card/Card%20-%20Component.md)
- [Price](../../../components/commerce/price/Price%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1797)
