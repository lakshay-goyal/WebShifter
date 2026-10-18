---
id: consent-banner
type: pattern
status: reference
version: 0.2.0
---
# Preference banner

Expose equal, understandable preference choices where the project requires them.

[Pattern category](../Trust%20-%20Pattern%20Library.md) · [Runnable composition](reference/consent-banner-reference.html) · [Composition CSS](reference/consent-banner.css)

## Content and anatomy

Short explanation, accept, reject and manage controls. This is a UI reference, not a determination of applicable consent requirements.

## Flow and state ownership

Optional tracking stays inactive until the real consent manager permits it. Reference shows choice feedback only; it stores nothing and loads no trackers.

## Failure and edge cases

Persisted preferences, region rules, expiry and withdrawal belong to the selected consent platform. Do not treat a banner click as a universal legal solution.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Equal button visibility; no forced focus capture or deceptive defaults. Provide a permanent way to reopen preferences in the real application.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Alert](../../../components/feedback/alert/Alert%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Cluster](../../../layouts/cluster/Cluster%20-%20Layout.md)

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2890)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
