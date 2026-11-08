---
title: "Interactivity API and block bindings"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Use modern core APIs when their contract fits; their presence in docs does not imply local implementation."
sources: ["interactivity", "block-bindings", "script-modules"]
repo_paths: ["modules/blocks"]
tags: ["wordpress", "04-blocks"]
api_versions: []
---

# Interactivity API and block bindings

The Interactivity API provides a standard frontend interaction model for blocks. Block Bindings connects supported block attributes to registered data sources. Both can reduce custom glue, but they solve different problems: interactive state/actions versus attribute data resolution.

## Local status

The repository's custom blocks use conventional build-free editor scripts and PHP rendering. No custom Interactivity store or Block Bindings source was found in the inspected block implementation. This page is a design route for future features, not a claim that the starter already includes these features.

For an interactive block, define initial server-rendered state, repeated-instance scope, actions, error/loading behavior, script-module dependencies, and the progressive-enhancement fallback. Keep credentials and privileged operations on the server and authenticate every mutating endpoint.

For bindings, choose the supported block/attribute pair and a named data source. Define schema, source resolution, visibility, editor behavior, cache invalidation, and fallback when data is missing. Avoid exposing arbitrary metadata by deriving a source directly from untrusted names.

Verify the exact API against installed core and test editor plus frontend behavior, duplicate block instances, missing data, anonymous/private access, and full-page caching. A binding that returns user-specific data cannot safely share a public cached HTML representation without deliberate partitioning or bypass.

## Official sources

- [interactivity](https://developer.wordpress.org/block-editor/reference-guides/interactivity-api/) · [[90-Sources/interactivity]]
- [block-bindings](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-bindings/) · [[90-Sources/block-bindings]]
- [script-modules](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/) · [[90-Sources/script-modules]]

## Repository evidence

- [modules/blocks](<../../modules/blocks>)
