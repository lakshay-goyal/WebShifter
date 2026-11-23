---
title: "nonces — official source"
type: "source"
updated: "2026-11-08"
status: "section-reviewed"
summary: "Provenance, review scope, and compiled uses for nonces."
sources: ["nonces"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# nonces — official source

Canonical requested reference: [nonces](https://developer.wordpress.org/apis/security/nonces/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/apis/security/nonces/
- Resolved URL: https://developer.wordpress.org/apis/security/nonces/
- Retrieved: `2026-11-08T07:52:46.991521+00:00`
- Review depth: **section-reviewed**
- Review scope: Authentication/authorization limits and guests
- Extracted main/article words: 1651 (an extraction size, not a review count)
- Upstream response SHA-256: `1c8c212a7543c990a0f5a2f019a7863a62cf9302fef4e46b1eeae6da957ec752`
- [Immutable metadata/excerpt record](<../raw/web/nonces/1c8c212a7543c990a0f5a2f019a7863a62cf9302fef4e46b1eeae6da957ec752.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[02-Architecture/Identity and Permissions]] — Separate authentication, object authorization, CSRF protection, public submission controls, and browser policy.
- [[06-Integrations/Forms Email and CRM]] — Trace one submission through authorization, validation, persistence, notification, events, and retention.
- [[05-Services/forms]] — Accessible contact forms with REST and no-JS submission paths, nonce and signed-token protection, rate limiting, honeypot, private submission storage and retention cleanup.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [nonces](https://developer.wordpress.org/apis/security/nonces/) · [[90-Sources/nonces]]
