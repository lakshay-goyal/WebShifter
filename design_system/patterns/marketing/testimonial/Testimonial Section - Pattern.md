---
id: testimonial
type: pattern
status: reference
version: 0.4.0
---
# Testimonial section

Present genuine attributed feedback with permission and context.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/testimonial-reference.html) · [Composition CSS](reference/testimonial.css)

## Content and anatomy

Quotation, real speaker name/role, source or permission record and optional approved portrait. Reference is explicitly fictional layout copy.

## Flow and state ownership

Static content; a real case-study link may add context. Do not create implied clients, outcomes or logos when no approved evidence exists.

## Failure and edge cases

No approved testimonial: omit the section or use factual service content. Long quotations remain readable; portrait is optional.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Use blockquote and cite appropriately, meaningful text attribution and a useful source destination when available. Do not autoplay a testimonial carousel.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Card](../../../components/content/card/Card%20-%20Component.md)
- [Avatar](../../../components/content/avatar/Avatar%20-%20Component.md)
- [Stack](../../../layouts/stack/Stack%20-%20Layout.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2974)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
