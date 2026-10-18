---
id: hero
type: pattern
status: reference
version: 0.2.0
---
# Hero section

Introduce one offer with a clear next action.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/hero-reference.html) · [Composition CSS](reference/hero.css)

## Content and anatomy

Eyebrow, heading, short description, primary action, optional secondary link and meaningful supporting image. Use a single page h1 in the final template.

## Flow and state ownership

Actions navigate to real project destinations. This example uses in-page anchors; align the offer and next section before adapting.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

No image: use a text-only variant. Long headings: rebalance columns rather than reducing type below the theme scale. Never present sample imagery as client proof.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

The offer and action remain understandable without the image. Image has a truthful alternative and reserved dimensions.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Responsive grid](../../../layouts/grid/Responsive%20Grid%20-%20Layout.md)
- [Stack](../../../layouts/stack/Stack%20-%20Layout.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Responsive image](../../../components/content/image/Responsive%20Image%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1673)
