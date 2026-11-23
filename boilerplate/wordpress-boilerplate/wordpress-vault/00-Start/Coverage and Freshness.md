---
title: "Coverage, review depth, and freshness"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Explicitly state what was researched, what is deferred, and when context must be revalidated."
sources: ["documentation", "developer"]
repo_paths: ["modules", "agency.config.json", "wordpress/site/composer.lock"]
tags: ["wordpress", "00-start"]
api_versions: []
---

# Coverage, review depth, and freshness

## Scope of this baseline

Captured on 2026-11-08: **94 curated primary-source URLs**, **94 currently captured**, plus repository source inspection and fingerprints. Every one of the **26 real service modules** has a contract page; the baseline selects 15. All typed setting keys, literal entry-file hook registrations, literal REST registrations, and the three Gutenberg block contracts are indexed.

Research spans plugin/MU loading, hooks, security/identity/nonces, REST/schema/pagination, content/types/taxonomies/meta/options/queries, caching/HTTP/jobs/mail/privacy/i18n, theme structure/templates/parts/styles/patterns/media/accessibility, Gutenberg attributes/supports/rendering/migrations/composition/modern APIs, Woo CRUD/HPOS/Store API/checkout, Abilities/MCP, and operational hardening/debug/backup/migration/CLI.

This is an in-depth **curated, repo-mapped synthesis**, not an exhaustive analysis of every WordPress page, function, hook, old version, or plugin. WordPress's complete reference is much larger and changes continuously. [[90-Sources/Documentation Domain Map]] records coverage and the next research routes.

## Evidence levels

| Label | Meaning |
|---|---|
| `section-reviewed` | Named relevant sections read for the stated local question; not every page/API field |
| `outline-reviewed` | Description/outline inspected for applicability; implementation needs exact section review |
| `captured-only` | Retrieval metadata available; no content review claim |
| Repository observation | Read/extracted from source at this baseline; not runtime activation |
| Guidance/proposal | Recommended implementation/testing; not shipped merely by documenting it |
| Verified with scope | Actual command/runtime evidence, with limits in the verification record |

Raw web records preserve URL/time/title/upstream SHA-256/short excerpt, **not full document bodies**. Full upstream pages remain canonical. A raw record's hash proves that metadata artifact has not changed; the recorded upstream hash is not a substitute for archived upstream bytes. Failed/stale captures remain historical. Source dossiers identify exact review scope and current affected notes.

## Freshness

Inspect current code and `repo-audit` before relying on repository facts. Re-open exact official API/endpoint/schema pages before changing an integration; verify installed core/Woo/adapter versions. Refresh after upgrades, new client compositions, incidents, changed API behavior, source redirects, or contradictions. Review active integrations at least monthly and before a release; version-sensitive facts should not wait for that interval.

Deferred: complete code-reference enumeration, every core editor block's options, classic-theme/Customizer/widgets internals, XML-RPC development, Multisite operations, Playground, enterprise hosting internals, every payment/ERP/translation/CDN vendor contract, and production activation. These need scoped sources if a real task requires them. See [[01-Repository/Verification Record]] for tests that did and did not run.

## Official sources

- [documentation](https://wordpress.org/documentation/) · [[90-Sources/documentation]]
- [developer](https://developer.wordpress.org/) · [[90-Sources/developer]]

## Repository evidence

- [modules](<../../modules>)
- [agency.config.json](<../../agency.config.json>)
- [wordpress/site/composer.lock](<../../wordpress/site/composer.lock>)
