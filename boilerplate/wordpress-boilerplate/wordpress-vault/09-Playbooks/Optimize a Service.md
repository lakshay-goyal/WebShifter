---
title: "Optimize a service interaction"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Measure one bottleneck, change the correct layer, and preserve the critical paths."
sources: ["optimization", "object-cache", "wp-query"]
repo_paths: ["modules/performance", "modules/media", "modules/search", "modules/cdn"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Optimize a service interaction

1. Read [[08-Operations/Performance Plan]], [[02-Architecture/Caching and Consistency]], the relevant service pages and [[01-Repository/Consistency Register]].
2. Capture a repeatable baseline: environment/composition, cold/warm cache, URL/user state, timings/queries/HTTP/assets and user outcome.
3. Identify the bottleneck and owning layer: media, queries/options, blocking HTTP, uncached HTML, unused assets, queue backlog, or external latency.
4. Define an expected improvement and regression paths. Change one coherent cause; do not turn every aggressive preset on together.
5. Compare equivalent measurements. Test editor/forms/consent/checkout/accessibility and privacy/cache partitioning affected by the change.
6. Verify invalidation and background runners; roll back if correctness regresses. File before/after evidence, code pointers, new constraints and follow-up questions; append log/lint.

An origin health response, a single synthetic score, or a smaller asset count cannot prove the entire repo is optimized.

## Official sources

- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]
- [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/) · [[90-Sources/object-cache]]
- [wp-query](https://developer.wordpress.org/reference/classes/wp_query/) · [[90-Sources/wp-query]]

## Repository evidence

- [modules/performance](<../../modules/performance>)
- [modules/media](<../../modules/media>)
- [modules/search](<../../modules/search>)
- [modules/cdn](<../../modules/cdn>)
