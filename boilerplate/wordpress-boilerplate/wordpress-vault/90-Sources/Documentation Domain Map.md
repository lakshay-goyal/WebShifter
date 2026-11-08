---
title: "Documentation domain map"
type: "hub"
updated: "2026-11-08"
status: "guidance"
summary: "Route broad WordPress handbook areas to compiled notes, exact sources, or explicit deferred research."
sources: ["documentation", "developer", "plugin-handbook", "theme-handbook", "block-handbook", "rest-handbook", "wp-cli"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# Documentation domain map

| Official domain | This vault's treatment | Next route |
|---|---|---|
| User docs: publishing/editor/media/Site Editor | Relevant workflows and persistence compiled | [[03-Theme/Publishing Navigation and SEO]], [[03-Theme/Templates Parts and Hierarchy]], [[03-Theme/Media and Responsive Images]] |
| Plugin handbook: hooks/MU/security/data/APIs | Core platform contracts and service ownership compiled | [[02-Architecture/Runtime and Hooks]], [[02-Architecture/Data Ownership]], [[02-Architecture/HTTP and Background Work]] |
| Theme handbook: block themes/settings/styles/templates/parts/patterns | Matched to current theme and token package | [[03-Theme/UI and Design Consistency]], [[03-Theme/Tokens and Theme JSON]] |
| Block Editor handbook | Metadata/rendering/migrations/composition plus three local blocks | [[04-Blocks/Block Architecture]], [[01-Repository/Editor Block Inventory]] |
| Block Editor API/package/core-block references | Selected concepts only; not every package/function/attribute | Verify exact installed core API when extending a block |
| REST handbook | Auth/routes/schema/payloads/pagination and local routes | [[06-Integrations/REST Contracts]], [[01-Repository/REST Inventory]] |
| Common APIs | Nonces/validation/escaping/transients/Abilities compiled | [[02-Architecture/Identity and Permissions]], [[07-Agents/Abilities and MCP]] |
| Code reference | Query/cache/SQL/media/robots/sitemap/health/rewrite selected sections | [[90-Sources/Source Registry]]; inspect exact function/hook before edits |
| Advanced administration | Security/performance/debug/backup/migration selected | [[08-Operations/Performance Plan]], [[08-Operations/Backups Recovery and Migration]] |
| WP-CLI | Local wrapper and operational use; not every command/subcommand | `wp help <command>` and current command reference |
| WooCommerce (separate project) | CRUD/HPOS/buyer API/checkout field boundaries | [[06-Integrations/WooCommerce and HPOS]], [[06-Integrations/Store API and Checkout]] |
| Abilities/MCP (versioned integration ecosystem) | Local schema/permission/adapter boundaries | [[07-Agents/Abilities and MCP]]; actual transport activation remains unverified |
| Classic themes, Customizer, widgets | Not the default architecture; detailed workflows deferred | Ingest exact handbook chapter if a selected plugin/theme requires it |
| Multisite | Isolation decision documented; network operations deferred | [[08-Operations/Backups Recovery and Migration]] |
| Playground, contributor internals, release engineering | Discovery links only; not required for current runtime | Official developer root and appropriate current handbook |
| Every plugin/provider/payment/ERP service | Not possible to infer from core docs | [[09-Playbooks/Integrate an External Service]] with provider-specific sources |

## How to expand coverage without creating a link dump

Take a concrete question, capture a primary source, review the exact relevant section/version, compare actual code, write the local consequences/failure modes/tests, link affected notes, update source registry/index/log, and lint. Source count alone is not evidence of understanding. Keep unreviewed references explicitly marked and avoid boilerplate pages that imply implementation.

## Official sources

- [documentation](https://wordpress.org/documentation/) · [[90-Sources/documentation]]
- [developer](https://developer.wordpress.org/) · [[90-Sources/developer]]
- [plugin-handbook](https://developer.wordpress.org/plugins/) · [[90-Sources/plugin-handbook]]
- [theme-handbook](https://developer.wordpress.org/themes/) · [[90-Sources/theme-handbook]]
- [block-handbook](https://developer.wordpress.org/block-editor/) · [[90-Sources/block-handbook]]
- [rest-handbook](https://developer.wordpress.org/rest-api/) · [[90-Sources/rest-handbook]]
- [wp-cli](https://developer.wordpress.org/cli/commands/) · [[90-Sources/wp-cli]]
