---
title: "backups — official source"
type: "source"
updated: "2026-11-08"
status: "outline-reviewed"
summary: "Provenance, review scope, and compiled uses for backups."
sources: ["backups"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# backups — official source

Canonical requested reference: [backups](https://developer.wordpress.org/advanced-administration/security/backup/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/advanced-administration/security/backup/
- Resolved URL: https://developer.wordpress.org/advanced-administration/security/backup/
- Retrieved: `2026-11-08T07:53:27.769247+00:00`
- Review depth: **outline-reviewed**
- Review scope: Opening description and topic outline inspected for repository applicability; not a full API/reference audit.
- Extracted main/article words: 1636 (an extraction size, not a review count)
- Upstream response SHA-256: `ffd239b3acbcab4d36733f83a826f44b6dde8a91c00e7491df510df71edb62d7`
- [Immutable metadata/excerpt record](<../raw/web/backups/ffd239b3acbcab4d36733f83a826f44b6dde8a91c00e7491df510df71edb62d7.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[08-Operations/Backups Recovery and Migration]] — Separate declared backup policy from scheduled copies and a proven recovery process.
- [[05-Services/backups]] — Configuration-only backup policy consumed by infrastructure/scripts/backup.sh, the deployment runbook and external schedulers. Contains no PHP.
- [[09-Playbooks/Deliver a Client]] — Use isolated composition, deployment, verification, and a reconciled vault handoff.
- [[09-Playbooks/Investigate and Recover]] — Use a narrow incident workflow with sanitized evidence and verified recovery.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [backups](https://developer.wordpress.org/advanced-administration/security/backup/) · [[90-Sources/backups]]
