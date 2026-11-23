---
title: "Agency Feature Grid contract"
type: "reference"
updated: "2026-11-08"
status: "guidance"
summary: "A responsive grid of features with an optional heading, introduction and icon text."
sources: ["block-metadata", "block-attributes"]
repo_paths: ["modules/blocks/blocks/feature-grid/block.json", "modules/blocks/blocks/feature-grid/index.asset.php", "modules/blocks/blocks/feature-grid/index.js", "modules/blocks/blocks/feature-grid/render.php", "modules/blocks/blocks/feature-grid/style.css"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Agency Feature Grid contract

Name `agency/feature-grid`, API version `3`, version `1.0.0`. A responsive grid of features with an optional heading, introduction and icon text.

## Attributes

| Attribute | Type | Default |
|---|---|---|
| `heading` | string | `""` |
| `intro` | string | `""` |
| `items` | array | `[]` |

## Supports and assets

```json
{
  "supports": {
    "html": false,
    "anchor": true,
    "align": [
      "wide",
      "full"
    ],
    "spacing": {
      "padding": true,
      "margin": true
    }
  },
  "editorScript": "file:./index.js",
  "style": "file:./style.css",
  "render": "file:./render.php"
}
```

Review `index.js`, `index.asset.php`, `render.php`, and `style.css` together. Verify escaped output, empty fields, URL safety, accessible headings/links, repeated instances, editor reload, and mobile layouts. Changing the content shape requires [[04-Blocks/Rendering and Migrations]]. This content block is supplied by [[05-Services/blocks]], not by a theme pattern.

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]
- [block-attributes](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-attributes/) · [[90-Sources/block-attributes]]

## Repository evidence

- [modules/blocks/blocks/feature-grid/block.json](<../../modules/blocks/blocks/feature-grid/block.json>)
- [modules/blocks/blocks/feature-grid/index.asset.php](<../../modules/blocks/blocks/feature-grid/index.asset.php>)
- [modules/blocks/blocks/feature-grid/index.js](<../../modules/blocks/blocks/feature-grid/index.js>)
- [modules/blocks/blocks/feature-grid/render.php](<../../modules/blocks/blocks/feature-grid/render.php>)
- [modules/blocks/blocks/feature-grid/style.css](<../../modules/blocks/blocks/feature-grid/style.css>)
