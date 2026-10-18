---
id: dashboard-toolbar
type: pattern
status: reference
version: 0.2.0
---
# Dashboard toolbar

Group a page title, record search and task actions above a data region.

[Pattern category](../Dashboards%20-%20Pattern%20Library.md) · [Runnable composition](reference/dashboard-toolbar-reference.html) · [Composition CSS](reference/dashboard-toolbar.css)

## Content and anatomy

Page heading, result context, search, filters and primary create action. Keep destructive bulk actions separate and dependent on actual selection.

## Flow and state ownership

Search updates route state; filters reset pagination; creation opens a real form. Reference reuses local search feedback and a sample table.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

No results, stale data and load errors are distinct. Avoid replacing an existing table with an unexplained spinner during every refresh.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Named search landmark, contextual table caption and stable keyboard order. Focus remains near the initiating control.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Search input](../../../components/forms/search-input/Search%20Input%20-%20Component.md)
- [Data table](../../../components/content/table/Data%20Table%20-%20Component.md)
- [Cluster](../../../layouts/cluster/Cluster%20-%20Layout.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2778)
