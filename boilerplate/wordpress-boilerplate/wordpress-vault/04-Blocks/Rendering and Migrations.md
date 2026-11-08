---
title: "Rendering, compatibility, and content migrations"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Choose dynamic/static rendering and protect existing content when block contracts change."
sources: ["block-rendering", "block-deprecation"]
repo_paths: ["modules/blocks/blocks/hero", "modules/blocks/blocks/feature-grid", "modules/blocks/blocks/cta"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Rendering, compatibility, and content migrations

Static blocks save frontend markup; dynamic blocks generate frontend output from current server code and stored attributes. Dynamic rendering reduces markup-version mismatch for server-owned output, but it still requires stable attribute semantics and a working registration/render callback. Disabling the service can affect stored content that uses its block types.

## Repository pattern

The three agency blocks render through PHP files, with frontend styles declared in metadata. Review how the editor saves attributes and what fallback is stored. A dynamic block may have little or no useful static fallback; removal needs a content inventory and migration plan rather than merely disabling a module.

For static markup/attribute changes, design deprecated versions and migrations using the documented API. Test representative old serialized content, and do not mutate prior deprecation logic accidentally through shared helpers. Transforming content once at upgrade differs from interpreting it on every render.

## Safe change procedure

Capture old content fixtures and expected output. Change schema/editor/render together. Open old and new posts, save/reload, inspect validation errors, and compare frontend markup. Test raw malicious attributes, missing values, a renamed variant, and a disabled/missing service. Use a staged content migration with backup and a bounded batch runner for large sites.

Registration/deprecation tests alone do not establish that edited content survives the real WordPress editor. Record browser evidence and a rollback plan for content-affecting releases.

## Official sources

- [block-rendering](https://developer.wordpress.org/block-editor/getting-started/fundamentals/static-dynamic-rendering/) · [[90-Sources/block-rendering]]
- [block-deprecation](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/) · [[90-Sources/block-deprecation]]

## Repository evidence

- [modules/blocks/blocks/hero](<../../modules/blocks/blocks/hero>)
- [modules/blocks/blocks/feature-grid](<../../modules/blocks/blocks/feature-grid>)
- [modules/blocks/blocks/cta](<../../modules/blocks/blocks/cta>)
