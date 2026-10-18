---
id: media-gallery
type: pattern
status: reference
version: 0.2.0
---
# Product media gallery

Allow deliberate selection among product images without autoplay.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/media-gallery-reference.html) · [Composition CSS](reference/media-gallery.css)

## Content and anatomy

Current image with reserved space, thumbnail buttons, contextual alternatives and optional caption. Videos need controls, captions and their own media handling.

## Flow and state ownership

Thumbnail activation changes the large image and selected button state; focus remains on the thumbnail. Reference uses one local illustration with alternative crops.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Broken media, one-image products, unavailable variant media and slow downloads need graceful handling. Do not reset selected variants on gallery changes.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Thumbnails have explicit names and aria-pressed states. The main image has meaningful alt; image changes do not create an excessive live announcement stream.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Responsive image](../../../components/content/image/Responsive%20Image%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Cluster](../../../layouts/cluster/Cluster%20-%20Layout.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2928)
