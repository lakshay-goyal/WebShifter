---
title: "block-metadata — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for block-metadata."
sources: ["block-metadata"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# block-metadata — official source

Canonical requested reference: [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/
- Resolved URL: https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/
- Retrieved: `2026-11-08T07:53:17.930703+00:00`
- Review depth: **section-reviewed**
- Review scope: Registration, render, scripts/modules and asset ownership
- Extracted main/article words: 3938 (an extraction size, not a review count)
- Upstream response SHA-256: `0c24c4bfd8bdd69ecaa42710c0e4a4e57b634a6542aeb455c02af43835a87844`
- [Immutable metadata/excerpt record](<../raw/web/block-metadata/0c24c4bfd8bdd69ecaa42710c0e4a4e57b634a6542aeb455c02af43835a87844.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[04-Blocks/Block Architecture]] — Distinguish business modules from Gutenberg block types and choose the smallest correct primitive.
- [[04-Blocks/Metadata Attributes and Supports]] — Keep saved data, editor controls, and PHP output aligned through block.json.
- [[05-Services/blocks]] — Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from block.json with server-side rendering and shared editor conventions.
- [[04-Blocks/cta]] — A focused closing call to action with a heading, short body and one button.
- [[04-Blocks/feature-grid]] — A responsive grid of features with an optional heading, introduction and icon text.
- [[04-Blocks/hero]] — A large headline, supporting copy and up to two calls to action.
- [[01-Repository/Editor Block Inventory]] — Locate exact metadata, editor scripts, render files, and existing attributes.
- [[09-Playbooks/Build a WordPress UI]] — Generate a theme page/component consistent with tokens, editor behavior, and service ownership.
- [[09-Playbooks/Build a Gutenberg Block]] — Extend the build-free block service with a complete editor/storage/render contract.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]
