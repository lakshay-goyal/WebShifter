---
title: "Assets and progressive enhancement"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Load scripts/styles through WordPress and preserve dependency, cache, and consent contracts."
sources: ["theme-assets", "script-modules", "interactivity"]
repo_paths: ["wordpress/themes/agency-block-theme/functions.php", "modules/blocks", "modules/performance/performance.php", "modules/analytics/analytics.php"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Assets and progressive enhancement

Use WordPress enqueue APIs for theme assets and block metadata for block assets. Register dependencies and versions deliberately; avoid duplicate React/WordPress packages, hard-coded script tags, or global scripts added for a single section. Separate editor-only code, frontend interactions, and shared styles.

## Current implementation

The theme enqueues its stylesheet and declares editor styles. The agency blocks use `wp.*` globals plus `index.asset.php` dependency declarations, with no frontend JavaScript build pipeline. Consent and forms ship their own lightweight output. A new interaction should fit that setup unless a measured requirement justifies new tooling.

Use modules and the Interactivity API only after checking the installed WordPress contract and existing dependencies. An accessible server-rendered initial state should remain useful before JavaScript starts. Avoid double mounting and global mutable state across repeated blocks.

## Performance tradeoffs

Check whether an asset is loaded on pages that use its feature. Avoid delaying the largest visible image or shipping a widget's heavy runtime everywhere. Keep asset versions for cache invalidation: the security module's version stripping overlaps performance settings and is recorded in [[01-Repository/Consistency Register]]. Dequeuing jQuery Migrate, Dashicons, Woo styles, or cart fragments requires actual regression checks.

Test editor loading, no-JS behavior, frontend console/network errors, script order, CSP/consent behavior, and cache busting after a release. Use handles/dependencies so later optimization can target exactly the owned asset.

## Official sources

- [theme-assets](https://developer.wordpress.org/themes/core-concepts/including-assets/) · [[90-Sources/theme-assets]]
- [script-modules](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/) · [[90-Sources/script-modules]]
- [interactivity](https://developer.wordpress.org/block-editor/reference-guides/interactivity-api/) · [[90-Sources/interactivity]]

## Repository evidence

- [wordpress/themes/agency-block-theme/functions.php](<../../wordpress/themes/agency-block-theme/functions.php>)
- [modules/blocks](<../../modules/blocks>)
- [modules/performance/performance.php](<../../modules/performance/performance.php>)
- [modules/analytics/analytics.php](<../../modules/analytics/analytics.php>)
