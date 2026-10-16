# Spacing and layout

[Foundations](Foundations%20-%20Overview.md) · [Layout primitives](../layouts/Layouts%20-%20Library.md)

Use the spacing scale for rhythm: 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 and 96 CSS pixels at the default root size. The stored values are rem, so they scale with user settings. Choose adjacent steps intentionally; avoid arbitrary margins around every element.

The semantic layer maps content gap, gutter, control padding and card padding onto that scale. Comfortable density is the default. Compact density reduces control/card spacing for operational interfaces while retaining usable controls; it is not a license to compress a storefront to spreadsheet density.

## Compose rather than repeat

- Container limits width and creates page gutters.
- Stack creates vertical rhythm.
- Cluster wraps related actions and tags.
- Grid adapts to available content space.
- Sidebar balances secondary and primary regions.
- Section adds page-level rhythm around an inner composition.

Use logical properties (`padding-inline`, `margin-block`, `inset-inline-end`) and natural DOM order. Content-driven wrapping is often more portable than a set of device names. Set a breakpoint only when the content needs a structural change.

`tokens/design-tokens.build.json` records a `48rem` composition breakpoint as metadata. CSS custom properties cannot be substituted directly into a media-query condition; write the literal from this configuration or generate the query during an adapter build. Do not publish a fake `@media (min-width: var(...))` example.

Avoid fixed page heights, absolute-positioned primary content and visual reordering that disagrees with keyboard order. Wide tables can scroll inside a labelled region; the surrounding page should not require horizontal scrolling.
