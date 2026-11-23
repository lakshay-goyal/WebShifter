---
title: "object-cache — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for object-cache."
sources: ["object-cache"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# object-cache — official source

Canonical requested reference: [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/reference/classes/wp_object_cache/
- Resolved URL: https://developer.wordpress.org/reference/classes/wp_object_cache/
- Retrieved: `2026-11-08T07:52:53.659253+00:00`
- Review depth: **section-reviewed**
- Review scope: Default non-persistence versus backend; compared with transient expiry contract
- Extracted main/article words: 4599 (an extraction size, not a review count)
- Upstream response SHA-256: `c37d06f122ecead967a22875bd2cc4adabaa9835de6c04c2a7443fb2fcefb99c`
- [Immutable metadata/excerpt record](<../raw/web/object-cache/c37d06f122ecead967a22875bd2cc4adabaa9835de6c04c2a7443fb2fcefb99c.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/Caching and Consistency]] — Treat cache keys, privacy, invalidation, and scheduler reliability as one design.
- [[08-Operations/Performance Plan]] — Measure user-facing paths and optimize the owning layer with explicit regression checks.
- [[08-Operations/Cache Policy]] — Define safe cacheable representations and verify both origin and edge behavior.
- [[09-Playbooks/Optimize a Service]] — Measure one bottleneck, change the correct layer, and preserve the critical paths.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/) · [[90-Sources/object-cache]]
