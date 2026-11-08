---
title: "rest-routes — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for rest-routes."
sources: ["rest-routes"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# rest-routes — official source

Canonical requested reference: [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/
- Resolved URL: https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/
- Retrieved: `2026-11-08T07:52:49.339496+00:00`
- Review depth: **section-reviewed**
- Review scope: Registration, permissions and argument schemas
- Extracted main/article words: 3482 (an extraction size, not a review count)
- Upstream response SHA-256: `65367fe765af189c87697daaee33f17b42d355f851d26bd5a8e4abf1ba6c2fe4`
- [Immutable metadata/excerpt record](<../raw/web/rest-routes/65367fe765af189c87697daaee33f17b42d355f851d26bd5a8e4abf1ba6c2fe4.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[06-Integrations/REST Contracts]] — Design routes with explicit schemas, object visibility, errors, and positive/negative evidence.
- [[06-Integrations/Headless Previews and Revalidation]] — Enable a decoupled frontend only with an explicit auth, content, cache, and failure contract.
- [[05-Services/core]] — Foundation block: runtime helpers, a health endpoint and the read-only block inspector in wp-admin. Every composition includes it.
- [[01-Repository/REST Inventory]] — Static route registrations with method/permission references and runtime caveats.
- [[09-Playbooks/Build a REST Route]] — Ship the route, its access policy, schema, response, and negative tests together.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]
