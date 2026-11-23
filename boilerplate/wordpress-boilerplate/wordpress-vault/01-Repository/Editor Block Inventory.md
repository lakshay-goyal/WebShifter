---
title: "Editor block inventory"
type: "reference"
updated: "2026-11-11"
status: "guidance"
summary: "Locate exact metadata, editor scripts, render files, and attributes for the three content blocks and the generated agency-ui component blocks."
sources: ["block-metadata"]
repo_paths: ["modules/blocks", "modules/components"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Editor block inventory

The repository has two block sources with deliberately different shapes.

## Content blocks (`modules/blocks`)

The `blocks` service supplies three build-free dynamic Gutenberg blocks. All
declare API v3, editor script, frontend style, and PHP rendering. Read their
individual contracts rather than guessing attributes from a screenshot.

- `agency/cta` → [[04-Blocks/cta]]
- `agency/feature-grid` → [[04-Blocks/feature-grid]]
- `agency/hero` → [[04-Blocks/hero]]

## Component blocks (`modules/components`)

The `components` service registers **one dynamic block per component manifest**
under the `agency-ui/*` namespace. There are 76 blocks (45 primitives, 14 commerce sections, six layouts and eleven additional storefront patterns), generated at runtime by `Blocks::register()`
from `components/*/component.json`. Examples:

- `agency-ui/button`, `agency-ui/card`, `agency-ui/badge`
- `agency-ui/text-input`, `agency-ui/checkbox`, `agency-ui/search-input`
- `agency-ui/header`, `agency-ui/tabs`, `agency-ui/pagination`
- `agency-ui/dialog`, `agency-ui/drawer`, `agency-ui/tooltip`
- `agency-ui/price`, `agency-ui/rating`, `agency-ui/product-card`

Each block:

- declares API v3, the `agency-ui` category, Dashicon, title, description and keywords;
- derives attributes from the manifest props and slots (string, boolean,
  integer, number, array, object);
- adds a `variables` object attribute for editor-level CSS custom-property
  overrides;
- uses the shared `agency-ui-editor` script (`wp-blocks`, `wp-element`,
  `wp-block-editor`, `wp-components`, `wp-i18n`, `wp-server-side-render`);
- renders server-side through `Renderer::render()` and `render.php`;
- registers a scoped `style_handles` entry only in `per-component` mode.

The shared editor script generates inspector controls from the localised
catalogue and uses `ServerSideRender` for a real PHP preview. There is no
per-component JavaScript and no build step.

Read [[05-Services/components]] for the service contract and
`modules/components/docs/COMPONENT-CATALOG.md` for the generated table.

Theme patterns are a different layer; see [[03-Theme/Patterns and Editor Curation]].
`load_styles: false` in either service changes frontend style loading and
requires an explicit theme/consumer styling plan.

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]

## Repository evidence

- [modules/blocks](<../../modules/blocks>)
- [modules/components](<../../modules/components>)
- [component catalogue](<../../modules/components/docs/COMPONENT-CATALOG.md>)

## Live storefront adapters (2026-11-11)

The theme also registers 32 `agency-storefront/*` blocks with server previews, including all 21 Shopify section catalogue types. These query native Woo data through the commerce service. See [[01-Repository/Storefront Parity]].


`inc/section-contracts.php` now supplies section-specific attributes and editor
controls instead of repeating title/limit/productId for every block. Home uses
three independent blocks. Complex lists use validated JSON; hero media uses the
media picker. Live Product grid exposes catalogue/category/tag/sale/featured/
ordered-ID/column/rating/wishlist/action controls. Pricing comparison and form
validation component manifests are in the generated catalogue. Store home,
Store campaign and Store support are native patterns. See [[01-Repository/Storefront Parity]].
