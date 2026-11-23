---
title: "Capability matrix"
type: "repository"
updated: "2026-11-11"
status: "guidance"
summary: "Separate catalogue, composition, runtime enablement, dependencies, and verification."
sources: []
repo_paths: ["agency.config.json", "modules"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Capability matrix

The baseline selects 19 modules from 29 real service modules. `_template` is excluded. A selected module can still do no work because its settings/provider/credentials/dependency are inactive. These are repository observations; external-service activation is not inferred.

| Module | Baseline | Default enabled | Plugin prerequisite | Owning reference |
|---|---|---|---|---|
| `accessibility` | selected | `true` | none | [[05-Services/accessibility]] |
| `admin-ux` | selected | `true` | none | [[05-Services/admin-ux]] |
| `ai-abilities` | optional | `true` | none | [[05-Services/ai-abilities]] |
| `analytics` | selected | `true` | none | [[05-Services/analytics]] |
| `backups` | optional | `true` | none | [[05-Services/backups]] |
| `blocks` | selected | `true` | none | [[05-Services/blocks]] |
| `cdn` | optional | `false` | none | [[05-Services/cdn]] |
| `comments` | selected | `true` | none | [[05-Services/comments]] |
| `commerce` | selected | `true` | woocommerce | [[05-Services/commerce]] |
| `components` | selected | `true` | none | [[05-Services/components]] |
| `consent` | selected | `true` | none | [[05-Services/consent]] |
| `core` | selected | `n/a` | none | [[05-Services/core]] |
| `crm-webhooks` | optional | `false` | none | [[05-Services/crm-webhooks]] |
| `diagnostics` | selected | `true` | none | [[05-Services/diagnostics]] |
| `email-automation` | optional | `false` | Persisted Tools email editor; WooCommerce for commerce hooks, none for login | [[01-Repository/Email Automation Runtime]] |
| `email` | selected | `true` | none | [[05-Services/email]] |
| `forms` | selected | `true` | none | [[05-Services/forms]] |
| `headless` | optional | `false` | none | [[05-Services/headless]] |
| `maintenance` | optional | `false` | none | [[05-Services/maintenance]] |
| `mcp` | optional | `false` | mcp-adapter | [[05-Services/mcp]] |
| `media` | selected | `true` | none | [[05-Services/media]] |
| `multilingual` | optional | `false` | none | [[05-Services/multilingual]] |
| `performance` | selected | `true` | none | [[05-Services/performance]] |
| `privacy` | optional | `true` | none | [[05-Services/privacy]] |
| `redirects` | selected | `true` | none | [[05-Services/redirects]] |
| `search` | selected | `true` | none | [[05-Services/search]] |
| `security` | selected | `true` | none | [[05-Services/security]] |
| `seo` | selected | `true` | none | [[05-Services/seo]] |
| `woocommerce` | selected | `true` | woocommerce | [[05-Services/woocommerce]] |

## Capabilities that need additional implementation or activation

- Redis/full-page cache/CDN edge rules: external provisioning, not supplied by the performance block.
- Backup schedule/retention/off-host/encryption/alerts/restore: platform operations, not implemented by policy declarations alone.
- Translation engine: choose/configure an integration; multilingual helpers only route/tag/switch.
- Decoupled frontend and authenticated preview/revalidation receiver: separate app work.
- Native Checkout company/phone policy and optional order consent are implemented; arbitrary client fields still use the supported Woo additional-fields API.
- MCP authenticated transport/client session: verify actual adapter/runtime integration.
- Custom Interactivity stores, Binding sources, Typebot, ERP-specific connectors: not implemented by this vault.

Use [[01-Repository/Verification Record]] for actual checks performed and [[01-Repository/Consistency Register]] for known issues.

## Repository evidence

- [agency.config.json](<../../agency.config.json>)
- [modules](<../../modules>)

Current storefront implementation and scoped native checkout evidence: [[01-Repository/Storefront Parity]].

## WhatsApp support — 2026-11-22

Optional client-owned WhatsApp integration, visual workflow editing, durable session execution and admin history are implemented with local evidence. Provider/platform activation remains client-specific. [[01-Repository/WhatsApp Support Runtime]] records the supported scope and acceptance boundary.

## Marketing history update — 2026-11-22

[[01-Repository/Marketing History]] records the newly implemented customer/campaign reporting, signed email feedback, WhatsApp selection retention, staff access and reviewed template campaigns. Existing client deployments require the guide’s migration/provider setup and acceptance checks.
