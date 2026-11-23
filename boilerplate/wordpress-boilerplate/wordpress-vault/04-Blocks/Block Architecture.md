---
title: "Editor blocks and service blocks are different"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Distinguish business modules from Gutenberg block types and choose the smallest correct primitive."
sources: ["block-handbook", "block-metadata", "shortcodes"]
repo_paths: ["modules/blocks/blocks.php", "modules/blocks/blocks", "wordpress/themes/agency-block-theme/patterns"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Editor blocks and service blocks are different

A **service block** is this repository's module directory with a manifest/settings/PHP entry/README. A **Gutenberg block** is an editor content unit registered with WordPress, normally through `block.json`. The `blocks` service supplies three Gutenberg block types. Treating these as the same abstraction leads to misplaced behavior and confusing dependencies.

## Choose a primitive

| Need | Prefer |
|---|---|
| Ordinary editorial paragraph/image/buttons/layout | Existing core blocks |
| Repeatable visual arrangement | Theme pattern |
| Shared layout frame | Template part |
| Reusable content structure/editor controls | Custom Gutenberg block |
| Service policy, private storage, endpoints | Service module |
| Lightweight insertion of existing service UI | Supported shortcode, such as forms |

The existing custom blocks are dynamic, build-free PHP-rendered blocks. Read their metadata, editor script, asset dependencies, render file, and stylesheet together. Keep business APIs independent of the active theme. Do not hide a service dependency in a pattern or put client business logic in `functions.php`.

A new editor block needs attribute schema, editing controls, content migration/deprecation strategy, frontend rendering, supported design controls, accessibility, i18n, and registration verification. Register through the owning service and `init`; do not edit generated copies.

## Official sources

- [block-handbook](https://developer.wordpress.org/block-editor/) · [[90-Sources/block-handbook]]
- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]
- [shortcodes](https://developer.wordpress.org/plugins/shortcodes/) · [[90-Sources/shortcodes]]

## Repository evidence

- [modules/blocks/blocks.php](<../../modules/blocks/blocks.php>)
- [modules/blocks/blocks](<../../modules/blocks/blocks>)
- [wordpress/themes/agency-block-theme/patterns](<../../wordpress/themes/agency-block-theme/patterns>)
