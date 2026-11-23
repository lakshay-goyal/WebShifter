---
title: "Performance plan across services"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Measure user-facing paths and optimize the owning layer with explicit regression checks."
sources: ["optimization", "wp-query", "object-cache", "http"]
repo_paths: ["modules/performance/performance.php", "modules/media/media.php", "modules/search/search.php", "modules/diagnostics/diagnostics.php"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Performance plan across services

## Baseline before tuning

Record environment, core/plugins, composition, cache warm/cold state, URL, device/network conditions, response headers, query/HTTP timings, asset sizes, and user outcomes. Compare repeatable conditions; do not attribute every faster response to the last changed setting.

## Optimization order for this repo

1. Fix slow/uncached origin work and accidental repeated queries or synchronous HTTP.
2. Optimize responsive media and the largest visible content; preserve dimensions.
3. Verify public-page caching, private-response bypass, and real invalidation.
4. Remove only demonstrably unused scripts/styles and preserve dependencies.
5. Inspect search/query scaling, autoloaded options/log caps, and background queues.
6. Recheck critical forms, checkout, editor, consent, and accessibility interactions.

`performance` trims assets and controls selected headers/Heartbeat. It is not a page/object-cache provisioning service. `media` tunes generated images; `cdn` handles purge integration; `search` changes main search SQL; `crm-webhooks` moves delivery off requests; `diagnostics` provides restricted evidence. Each service has different activation and failure conditions.

## Tradeoffs

Removing jQuery Migrate may break older scripts. Removing Woo styles may break the active checkout. Disabling cart fragments can stale the header cart. Removing asset version queries can make deployments serve stale assets. More image sizes cost processing/storage. Aggressive full purges cause cold-cache load. More preconnects are not automatically faster.

Set a concrete target per user journey and inspect the actual bottleneck. Revert a change that breaks correctness even if an isolated score improves. Capture before/after evidence and include the relevant regression checks rather than declaring all services “optimized” from a single page score.

## Official sources

- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]
- [wp-query](https://developer.wordpress.org/reference/classes/wp_query/) · [[90-Sources/wp-query]]
- [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/) · [[90-Sources/object-cache]]
- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]

## Repository evidence

- [modules/performance/performance.php](<../../modules/performance/performance.php>)
- [modules/media/media.php](<../../modules/media/media.php>)
- [modules/search/search.php](<../../modules/search/search.php>)
- [modules/diagnostics/diagnostics.php](<../../modules/diagnostics/diagnostics.php>)
