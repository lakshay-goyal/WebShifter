---
id: collection-filters
type: pattern
status: reference
version: 0.2.0
---
# Collection filters

Keep filtering, sort and result status consistent with addressable catalog state.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/collection-filters-reference.html) · [Composition CSS](reference/collection-filters.css)

## Content and anatomy

Filter groups, sort select, Apply and Reset actions, result count, product grid and pagination. This reference demonstrates the controls, not a real data query.

## Flow and state ownership

On Apply, serialize state into route parameters; reset page to 1; request results; ignore stale responses; announce count. Restore state on back/forward navigation. Reference reports selected controls locally.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

No matches offers clear filters. Query failure preserves choices and retry. Unknown parameters fall back predictably.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

All controls are labelled, query state can be shared by URL in production, and results never silently reset selected filters.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Checkbox](../../../components/forms/checkbox/Checkbox%20-%20Component.md)
- [Select](../../../components/forms/select/Select%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Responsive grid](../../../layouts/grid/Responsive%20Grid%20-%20Layout.md)
- [Product card](../../../components/commerce/product-card/Product%20Card%20-%20Component.md)
- [Pagination](../../../components/navigation/pagination/Pagination%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2422)
