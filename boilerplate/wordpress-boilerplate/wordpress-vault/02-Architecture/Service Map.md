---
title: "Service map and interaction ownership"
type: "hub"
updated: "2026-11-09"
status: "guidance"
summary: "Follow dependency chains from UI to service, storage, background work, and external systems."
sources: []
repo_paths: ["docs/architecture/overview.md", "modules", "agency.config.json", "packages/design-tokens"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Service map and interaction ownership

## Runtime chain

Composition CLI → generated mu-plugin loader → selected service callbacks → native block theme/WordPress APIs. Shared tokens feed presentation artifacts. Optional Woo/headless/AI integrations add explicit branches; they do not replace the baseline by existing in the catalogue.

| Scenario | Collaborators | Correctness boundary |
|---|---|---|
| Publish a page | editor, content APIs, theme, SEO, search, CDN, optional headless/CRM | Status/visibility, derived pages, reliable invalidation/events |
| Submit a lead | forms → private CPT → mail/event → CRM queue; privacy | Intended public submit, no public stored reads, honest failure state |
| Consent and tracking | consent → deferred analytics/custom scripts | No unwanted pre-choice requests, one tracking owner, revoke limits |
| Browse and filter | commerce → ProductRepository/Filters → section components → theme | Published data only, safe query parsing, component escaping |
| Buy a product | commerce → Woo cart/session → checkout/payment → order store → email/CRM/privacy | Real totals/stock/payment, buyer isolation, CRUD/HPOS |
| Serve an image | media sizes/format → attachment rendering → theme → CDN | Responsive dimensions/quality/alternatives, cache variants |
| Run AI content tools | abilities → capability/object guards → REST/MCP | Least privilege, schemas, bounded reads, optional draft-only writes |
| Operate and recover | diagnostics/security/maintenance/backups + host scheduler | Restricted evidence, safe statuses, real backup copies and restore |

## Overlapping responsibilities to reconcile

- `security.remove_version` versus performance asset versions.
- Forms retention versus privacy pruning.
- SEO deferral versus another SEO plugin's output.
- CDN provider tags versus headless cache tags.
- Consent module absence versus analytics fallback.
- Woo classic checkout fields versus Checkout Block field APIs.
- Origin bypass headers versus CDN cache rules.

Read [[01-Repository/Consistency Register]] before optimizing across services. Hard dependencies are in manifests; optional interactions above must remain safe when a collaborator is unselected/disabled. Use the Canvas for a visual map, then inspect the exact code path rather than assuming every arrow executes.

## Repository evidence

- [docs/architecture/overview.md](<../../docs/architecture/overview.md>)
- [modules](<../../modules>)
- [agency.config.json](<../../agency.config.json>)
- [packages/design-tokens](<../../packages/design-tokens>)
