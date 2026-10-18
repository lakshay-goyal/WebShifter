---
id: site-footer
type: pattern
status: reference
version: 0.3.0
---
# Site footer

Provide durable utility navigation and business identity.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/site-footer-reference.html) · [Composition CSS](reference/site-footer.css)

## Content and anatomy

Brand identity, grouped destination links, contact route, copyright and real policy destinations. Newsletter signup belongs to a real validated form.

## Flow and state ownership

Footer links navigate. Do not install tracking or imply consent from use of the footer.

## Failure and edge cases

Render only real social profiles, addresses and policies. A missing policy destination is a content blocker for launch, not a placeholder URL to ship.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Named footer navigation groups remain distinguishable. Links wrap and are operable without hover.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Responsive grid](../../../layouts/grid/Responsive%20Grid%20-%20Layout.md)
- [Container](../../../layouts/container/Container%20-%20Layout.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2212)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
