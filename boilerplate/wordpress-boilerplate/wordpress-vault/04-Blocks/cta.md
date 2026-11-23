---
title: "Agency Call to Action contract"
type: "reference"
updated: "2026-11-08"
status: "guidance"
summary: "A focused closing call to action with a heading, short body and one button."
sources: ["block-metadata", "block-attributes"]
repo_paths: ["modules/blocks/blocks/cta/block.json", "modules/blocks/blocks/cta/index.asset.php", "modules/blocks/blocks/cta/index.js", "modules/blocks/blocks/cta/render.php", "modules/blocks/blocks/cta/style.css"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Agency Call to Action contract

Name `agency/cta`, API version `3`, version `1.0.0`. A focused closing call to action with a heading, short body and one button.

## Attributes

| Attribute | Type | Default |
|---|---|---|
| `heading` | string | `""` |
| `body` | string | `""` |
| `buttonLabel` | string | `""` |
| `buttonUrl` | string | `""` |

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

- [modules/blocks/blocks/cta/block.json](<../../modules/blocks/blocks/cta/block.json>)
- [modules/blocks/blocks/cta/index.asset.php](<../../modules/blocks/blocks/cta/index.asset.php>)
- [modules/blocks/blocks/cta/index.js](<../../modules/blocks/blocks/cta/index.js>)
- [modules/blocks/blocks/cta/render.php](<../../modules/blocks/blocks/cta/render.php>)
- [modules/blocks/blocks/cta/style.css](<../../modules/blocks/blocks/cta/style.css>)
