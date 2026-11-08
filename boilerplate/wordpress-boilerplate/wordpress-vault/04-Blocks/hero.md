---
title: "Agency Hero contract"
type: "reference"
updated: "2026-11-08"
status: "guidance"
summary: "A large headline, supporting copy and up to two calls to action."
sources: ["block-metadata", "block-attributes"]
repo_paths: ["modules/blocks/blocks/hero/block.json", "modules/blocks/blocks/hero/index.asset.php", "modules/blocks/blocks/hero/index.js", "modules/blocks/blocks/hero/render.php", "modules/blocks/blocks/hero/style.css"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Agency Hero contract

Name `agency/hero`, API version `3`, version `1.0.0`. A large headline, supporting copy and up to two calls to action.

## Attributes

| Attribute | Type | Default |
|---|---|---|
| `eyebrow` | string | `""` |
| `heading` | string | `""` |
| `body` | string | `""` |
| `primaryLabel` | string | `""` |
| `primaryUrl` | string | `""` |
| `secondaryLabel` | string | `""` |
| `secondaryUrl` | string | `""` |
| `variant` | string | `"default"` |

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

- [modules/blocks/blocks/hero/block.json](<../../modules/blocks/blocks/hero/block.json>)
- [modules/blocks/blocks/hero/index.asset.php](<../../modules/blocks/blocks/hero/index.asset.php>)
- [modules/blocks/blocks/hero/index.js](<../../modules/blocks/blocks/hero/index.js>)
- [modules/blocks/blocks/hero/render.php](<../../modules/blocks/blocks/hero/render.php>)
- [modules/blocks/blocks/hero/style.css](<../../modules/blocks/blocks/hero/style.css>)
