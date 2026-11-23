---
title: "Coverage and freshness"
type: "policy"
updated: "2026-11-06"
status: "guidance"
summary: "Explicit scope, evidence levels, exclusions, and refresh triggers for this documentation snapshot."
sources: ["versioning", "api-overview"]
repo_paths: []
tags: ["shopify", "start"]
api_versions: []
---

# Coverage and freshness

## What this is

A curated, repo-mapped engineering wiki, captured on **2026-11-06**, plus an archive of the official pages used to build it. Shopify publishes far more reference fields, tutorials, changelogs, and historical versions than one synthesis can fully analyze. This vault does **not** claim to contain or exhaustively review every Shopify page. Use the source registry for the exact captured set and review depth.

The initial research spans APIs and authentication, Hydrogen 2026-10, Storefront and Customer Account APIs, Oxygen, admin apps, custom data, webhooks and Events, the 14 local extension scaffolds, Functions activation, mobile Checkout Kit, commerce services, Sidekick, UCP, themes, security, privacy, performance, deployment, and testing.

## Evidence levels

| Label | Meaning |
|---|---|
| `section-reviewed` source | Relevant guide sections were read for local architecture and implementation guidance. Large references remain scoped to the sections used, not field-by-field review. |
| `outline-reviewed` source | Headings and relevant constraints were inspected; open the raw document for complete examples and details. |
| `captured-only` source | Preserved for follow-up context; no claim that its whole body was analyzed. |
| Repository observation | Read from the current tracked files; runtime success must be separately demonstrated. |
| Proposed guidance | Engineering recommendation derived from source and repo context; not implemented by creating this vault. |
| Historical verification | Previous check recorded in `docs/completion-record.md`; this session did not repeat those commerce/runtime checks. |

## Freshness rules

- Exact fields, mutation inputs, error codes, scope names, plan requirements, limits, and target availability must be rechecked before implementation. Dates are evidence timestamps, not guarantees.
- Pin reference URLs to the version actually used. `latest`, unversioned build guides, and redirects are moving references. The manifest retains requested and canonical locations; a redirect is not proof that a requested historical reference was honored.
- Refresh after API upgrades, dependency changes, new client setup, new surfaces, production incidents, or conflicting evidence. Review active surfaces at least monthly and during each quarterly Shopify API cycle.
- Never upgrade every surface to one shared version blindly. App Admin API, UI extensions, Functions, SDK releases, Expo, and UCP negotiate/version independently.

## Deferred areas

No client credentials, private admin data, actual merchant settings, App Store review result, payment onboarding, native device evidence, production deployment, or authenticated schema introspection were available for this documentation task. Exact production eligibility remains a per-client check. Marketplace vendors and business-specific ERP/CRM schemas need separate source ingestion.

The Typebot reference is unconfirmed: the inspected tree contains no Typebot package, source folder, or integration. [[01-Repository/Template Identity]] records this explicitly. Do not invent Typebot runtime behavior.

For large Function/API references, only relevant contracts are synthesized; full captured reference content is available under `raw/`. The corpus is a dated research baseline, while live Shopify documentation and verified schemas remain authoritative for new API work.

## Related notes

[[90-Sources/Source Registry]] · [[01-Repository/Template Identity]] · [[01-Repository/Consistency Register]]

## Official sources

- [versioning](https://shopify.dev/docs/api/usage/versioning) · [[90-Sources/versioning]]
- [api-overview](https://shopify.dev/docs/api) · [[90-Sources/api-overview]]
