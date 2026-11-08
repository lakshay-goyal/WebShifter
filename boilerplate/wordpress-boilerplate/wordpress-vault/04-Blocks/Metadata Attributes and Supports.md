---
title: "Metadata, attributes, supports, and wrappers"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Keep saved data, editor controls, and PHP output aligned through block.json."
sources: ["block-metadata", "block-attributes", "block-supports", "block-wrapper"]
repo_paths: ["modules/blocks/blocks"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Metadata, attributes, supports, and wrappers

`block.json` is the shared metadata contract for registration, attributes, supports, and assets. An attribute's type/default/source determines how editor data is serialized and recovered. Arrays/objects need explicit structure and validation at consuming boundaries; typed editor metadata does not sanitize arbitrary REST or stored input.

Supports enable standard controls such as spacing, alignment, anchors, and colors. Their attributes/styles must reach the wrapper. Use editor wrapper helpers and PHP `get_block_wrapper_attributes()` consistently so alignment, custom classes, anchors, and generated styles work on both surfaces. Escape each dynamic output for its actual destination.

## Existing contracts

`agency/hero` has eyebrow/heading/body, two CTA label+URL pairs, and a default/primary variant. `agency/feature-grid` has heading/intro/items. `agency/cta` has heading/body/buttonLabel/buttonUrl. All use API v3, no raw HTML editing, anchor support, wide/full alignment, and margin/padding support. The [[01-Repository/Editor Block Inventory]] records every attribute/default and file.

When adding controls, update metadata, editor state, PHP rendering, and empty/fallback behavior together. Test malformed attributes and unsafe URLs on the server. Avoid changing a default to silently reinterpret previously saved content.

Verify inserter registration, editing, save/reload, frontend source, repeated instances, alignments, spacing, custom anchor, empty values, and translations. If a supported property appears in the editor but not the page, inspect the actual wrapper rather than adding unrelated CSS.

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]
- [block-attributes](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-attributes/) · [[90-Sources/block-attributes]]
- [block-supports](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/) · [[90-Sources/block-supports]]
- [block-wrapper](https://developer.wordpress.org/block-editor/getting-started/fundamentals/block-wrapper/) · [[90-Sources/block-wrapper]]

## Repository evidence

- [modules/blocks/blocks](<../../modules/blocks/blocks>)
