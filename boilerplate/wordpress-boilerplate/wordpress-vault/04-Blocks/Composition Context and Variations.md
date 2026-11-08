---
title: "InnerBlocks, context, and variations"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Use native composition and editor curation without confusing convenience with authorization."
sources: ["inner-blocks", "block-context", "block-variations", "block-locking"]
repo_paths: ["modules/blocks/blocks", "wordpress/themes/agency-block-theme/patterns"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# InnerBlocks, context, and variations

`InnerBlocks` enables nested editable content, with templates and allowed-child relationships. Block context passes values through the block tree to descendants that explicitly consume them. Variations offer predefined starting configurations of a block; a variation is not a new storage type or an independent service.

## Fit for this starter

The current agency blocks have fixed attribute-driven editing interfaces. Introducing nested blocks is an intentional content-contract change, not a styling tweak. Prefer core Group/Columns/Buttons in a theme pattern when native composition satisfies the design. Use a new parent/child block relationship when editors need a reusable semantic structure with controlled children.

Define ownership of content and layout, allowed children, template defaults, optional versus required children, context names, and fallback when a provider is absent. Avoid reading unrelated global state when explicit context/attributes provide a stable contract. Use variations for sensible starts and block styles for purely visual alternatives.

Locking can reduce accidental layout changes; it does not authorize or deny privileged writes. Test editor controls, nesting, keyboard movement, duplication, conversion, translations, and save/reopen on existing content. Inspect current WordPress support before copying a newer context/variation example.

## Official sources

- [inner-blocks](https://developer.wordpress.org/block-editor/how-to-guides/block-tutorial/nested-blocks-inner-blocks/) · [[90-Sources/inner-blocks]]
- [block-context](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-context/) · [[90-Sources/block-context]]
- [block-variations](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-variations/) · [[90-Sources/block-variations]]
- [block-locking](https://developer.wordpress.org/block-editor/how-to-guides/curating-the-editor-experience/block-locking/) · [[90-Sources/block-locking]]

## Repository evidence

- [modules/blocks/blocks](<../../modules/blocks/blocks>)
- [wordpress/themes/agency-block-theme/patterns](<../../wordpress/themes/agency-block-theme/patterns>)
