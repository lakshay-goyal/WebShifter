---
title: "http — official source"
type: "source"
updated: "2026-11-08"
status: "outline-reviewed"
summary: "Provenance, review scope, and compiled uses for http."
sources: ["http"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# http — official source

Canonical requested reference: [http](https://developer.wordpress.org/plugins/http-api/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/plugins/http-api/
- Resolved URL: https://developer.wordpress.org/plugins/http-api/
- Retrieved: `2026-11-08T07:52:55.839261+00:00`
- Review depth: **outline-reviewed**
- Review scope: Opening description and topic outline inspected for repository applicability; not a full API/reference audit.
- Extracted main/article words: 2893 (an extraction size, not a review count)
- Upstream response SHA-256: `fc98fb6409617d19027e0b6bc38472e10cb151f94b3736034a6d2d60a3893f97`
- [Immutable metadata/excerpt record](<../raw/web/http/fc98fb6409617d19027e0b6bc38472e10cb151f94b3736034a6d2d60a3893f97.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/HTTP and Background Work]] — Keep remote service latency off interactive requests and make failures observable.
- [[06-Integrations/Webhooks and Idempotency]] — Preserve event identity and verify raw-body signatures across retries and receiver failures.
- [[08-Operations/Performance Plan]] — Measure user-facing paths and optimize the owning layer with explicit regression checks.
- [[05-Services/crm-webhooks]] — Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, background retries and a private delivery log.
- [[09-Playbooks/Integrate an External Service]] — Add a narrow client-aware connector with verified authentication, delivery, retries, and ownership.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]
