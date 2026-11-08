---
title: "Editor block inventory"
type: "reference"
updated: "2026-11-08"
status: "guidance"
summary: "Locate exact metadata, editor scripts, render files, and existing attributes."
sources: ["block-metadata"]
repo_paths: ["modules/blocks"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Editor block inventory

The `blocks` service supplies three build-free dynamic Gutenberg blocks. All declare API v3, editor script, frontend style, and PHP rendering. Read their individual contracts rather than guessing attributes from a screenshot.

- `agency/cta` → [[04-Blocks/cta]]
- `agency/feature-grid` → [[04-Blocks/feature-grid]]
- `agency/hero` → [[04-Blocks/hero]]

Theme patterns are a different layer; see [[03-Theme/Patterns and Editor Curation]]. `load_styles: false` in the blocks service changes frontend style loading and requires an explicit theme/consumer styling plan.

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]

## Repository evidence

- [modules/blocks](<../../modules/blocks>)
