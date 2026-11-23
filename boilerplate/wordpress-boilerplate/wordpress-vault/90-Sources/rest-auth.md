---
title: "rest-auth — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for rest-auth."
sources: ["rest-auth"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# rest-auth — official source

Canonical requested reference: [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/
- Resolved URL: https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/
- Retrieved: `2026-11-08T07:52:49.396145+00:00`
- Review depth: **section-reviewed**
- Review scope: Cookie/nonces and Application Passwords
- Extracted main/article words: 640 (an extraction size, not a review count)
- Upstream response SHA-256: `a407fe7f0098edbfcbfe037f026f66b2ad55b01260cb71eec64fd07db0835029`
- [Immutable metadata/excerpt record](<../raw/web/rest-auth/a407fe7f0098edbfcbfe037f026f66b2ad55b01260cb71eec64fd07db0835029.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/Identity and Permissions]] — Separate authentication, object authorization, CSRF protection, public submission controls, and browser policy.
- [[06-Integrations/REST Contracts]] — Design routes with explicit schemas, object visibility, errors, and positive/negative evidence.
- [[06-Integrations/Headless Previews and Revalidation]] — Enable a decoupled frontend only with an explicit auth, content, cache, and failure contract.
- [[07-Agents/Abilities and MCP]] — Expose bounded, typed, permissioned operations through a dedicated identity.
- [[01-Repository/REST Inventory]] — Static route registrations with method/permission references and runtime caveats.
- [[09-Playbooks/Build a REST Route]] — Ship the route, its access policy, schema, response, and negative tests together.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]
