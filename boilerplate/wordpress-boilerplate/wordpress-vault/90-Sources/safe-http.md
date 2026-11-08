---
title: "safe-http — official source"
type: "source"
updated: "2026-11-08"
status: "outline-reviewed"
summary: "Provenance, review scope, and compiled uses for safe-http."
sources: ["safe-http"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# safe-http — official source

Canonical requested reference: [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/reference/functions/wp_safe_remote_post/
- Resolved URL: https://developer.wordpress.org/reference/functions/wp_safe_remote_post/
- Retrieved: `2026-11-08T07:52:56.125365+00:00`
- Review depth: **outline-reviewed**
- Review scope: Opening description and topic outline inspected for repository applicability; not a full API/reference audit.
- Extracted main/article words: 254 (an extraction size, not a review count)
- Upstream response SHA-256: `b44b4282e25a6a3df2dae054014357737b71fcf324ad60d3de96a0280646c52b`
- [Immutable metadata/excerpt record](<../raw/web/safe-http/b44b4282e25a6a3df2dae054014357737b71fcf324ad60d3de96a0280646c52b.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/HTTP and Background Work]] — Keep remote service latency off interactive requests and make failures observable.
- [[06-Integrations/Webhooks and Idempotency]] — Preserve event identity and verify raw-body signatures across retries and receiver failures.
- [[08-Operations/Security and Input Boundaries]] — Validate at entry, authorize each action, escape at output, and minimize secrets/logging.
- [[09-Playbooks/Integrate an External Service]] — Add a narrow client-aware connector with verified authentication, delivery, retries, and ownership.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]
