---
id: product-grid
type: pattern
status: reference
version: 0.5.0
---
# Product grid

Present a browsable product set with a stable card contract.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/product-grid-reference.html) · [Composition CSS](reference/product-grid.css)

## Content and anatomy

Section heading, optional description, one "view all" destination and a set of product cards. The rail variant keeps the same card contract in a horizontal, scroll-snapped row. Every card carries its own media, title link, price and one primary action; the grid adds no competing action.

## Flow and state ownership

The adapter supplies the ordered result set, availability, ratings and prices. Use the grid for collections, search results, recently viewed and recommendations. Loading uses skeleton cards that reserve the card geometry; empty and no-results states are separate compositions. Recommendations must be labelled and must not replace required results.

## Failure and edge cases

Uneven card content, missing media, long titles, one-item grids and mixed currency must remain aligned. A rail needs a keyboard-reachable scroll region and must not hide essential content behind hover. Do not reorder results silently when personalisation fails; show the unpersonalised order.

## Customize and adapt

Select the brand, mode and density before styling. Override semantic tokens first, then a local grid variable. Change the column minimum or rail width through a named project variant rather than editing the shared source. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Cards keep one meaningful destination and one primary action. Titles wrap without collision; prices use real currency; out-of-stock cards still allow the title link. Verify keyboard order, 320px, 200% text, long and localised titles, missing images and both modes.

This reference does not imply a validated platform integration.

## Dependencies

- [Product card](../../../components/commerce/product-card/Product%20Card%20-%20Component.md)
- [Link](../../../components/actions/link/Link%20-%20Component.md)

Figma: pending native capture after the next library import.

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
