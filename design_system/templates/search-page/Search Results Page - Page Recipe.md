---
id: search-page
type: template
status: reference
version: 0.5.0
---
# Search results page

[All page recipes](../Page%20Recipes%20-%20Library.md) · [Runnable composition](reference/search-page-reference.html)

## Outline

Query and search form → filter rail → result count → product grid → pagination. No-results and failed-request states stay on the same page so the shopper can recover without losing the query.

## Required implementation

Real search endpoint or platform search, URL-backed query/filter/sort state, result count, availability and add-to-cart. Distinguish zero results from a failed request. Preserve the query when filters change.

Build the reusable project components first, then compose this page from them. Preserve each component's state and keyboard contract and load its dependency closure. Use the platform's native search, routing and editor mechanisms; this recipe is not a complete backend or theme.

## Responsive and brand adaptation

Use the container, stack and grid primitives, selecting the client's theme and density before adding page-specific CSS. The filter rail becomes a disclosure or overlay on narrow views. Keep the summary and recovery actions near the results. Long queries, translated labels and missing media must remain readable.

## Acceptance

Verify keyboard search, filter and sort persistence, pagination, zero results, failed requests, long queries and 320px. Confirm that no-results is not announced as an error and that retry cannot duplicate a request.

Also verify 200% text, both modes, screen-reader announcements and the platform editor/runtime. Record the selected version and intentional deviations in the project manifest.

## Dependencies

- [Search input](../../components/forms/search-input/Search%20Input%20-%20Component.md)
- [Collection filters](../../patterns/commerce/collection-filters/Collection%20Filters%20-%20Pattern.md)
- [Product grid](../../patterns/commerce/product-grid/Product%20Grid%20-%20Pattern.md)
- [Pagination](../../components/navigation/pagination/Pagination%20-%20Component.md)
- [Empty state](../../components/feedback/empty-state/Empty%20State%20-%20Component.md)
- [Alert](../../components/feedback/alert/Alert%20-%20Component.md)

Figma: pending native capture after the next library import.
