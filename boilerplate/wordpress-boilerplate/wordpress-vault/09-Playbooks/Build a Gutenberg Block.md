---
title: "Build a Gutenberg block"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Extend the build-free block service with a complete editor/storage/render contract."
sources: ["block-metadata", "block-rendering", "block-deprecation"]
repo_paths: ["modules/blocks"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Build a Gutenberg block

1. Read [[04-Blocks/Block Architecture]], [[04-Blocks/Metadata Attributes and Supports]], [[04-Blocks/Rendering and Migrations]], and the local blocks README/manifest.
2. Decide whether core blocks/a pattern already solve the requirement. Define name/attributes/defaults/supports, edit controls, dynamic/static rendering, old-content behavior, and accessibility.
3. Add source files under the owning module, following the existing `block.json`, `index.js`, `index.asset.php`, `render.php`, and style pattern. Extend the registration list if adding another agency block.
4. Keep editor dependencies in the asset contract, server escaping in rendering, and business data in service APIs. Update manifests/settings only if code reads the setting.
5. Lint source PHP and the blocks service, validate all modules, sync generated output, and boot health.
6. Browser-test inserter, editing, repeated instances, save/reopen, align/spacing/anchor, old content and missing values. Test server-rendered output with unsafe strings/URLs.
7. Add a content migration/deprecation plan when needed, update the block inventory and source links, append log, lint vault.

Do not copy a compiled mu-plugin block back into source or introduce a new frontend framework for a simple editor control.

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]
- [block-rendering](https://developer.wordpress.org/block-editor/getting-started/fundamentals/static-dynamic-rendering/) · [[90-Sources/block-rendering]]
- [block-deprecation](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/) · [[90-Sources/block-deprecation]]

## Repository evidence

- [modules/blocks](<../../modules/blocks>)
