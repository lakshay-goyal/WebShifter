---
title: "wp-query — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for wp-query."
sources: ["wp-query"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# wp-query — official source

Canonical requested reference: [wp-query](https://developer.wordpress.org/reference/classes/wp_query/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/reference/classes/wp_query/
- Resolved URL: https://developer.wordpress.org/reference/classes/wp_query/
- Retrieved: `2026-11-08T07:52:53.941583+00:00`
- Review depth: **section-reviewed**
- Review scope: Bounded queries, no_found_rows, cache parameters only; not all 33k words
- Extracted main/article words: 33232 (an extraction size, not a review count)
- Upstream response SHA-256: `ca0f96f944377fe8f4dbad006795370a5114e66ceb5c752d196da65b45761768`
- [Immutable metadata/excerpt record](<../raw/web/wp-query/ca0f96f944377fe8f4dbad006795370a5114e66ceb5c752d196da65b45761768.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/Content Models and Queries]] — Model content first, then bound queries and preserve WordPress visibility rules.
- [[08-Operations/Performance Plan]] — Measure user-facing paths and optimize the owning layer with explicit regression checks.
- [[05-Services/search]] — Weighted title, excerpt and content relevance for front-end search, post-type and exclusion limits, short-query handling and optional admin search improvements.
- [[09-Playbooks/Optimize a Service]] — Measure one bottleneck, change the correct layer, and preserve the critical paths.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [wp-query](https://developer.wordpress.org/reference/classes/wp_query/) · [[90-Sources/wp-query]]
