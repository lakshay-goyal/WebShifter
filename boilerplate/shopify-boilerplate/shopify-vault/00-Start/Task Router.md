---
title: "Task router"
type: "hub"
updated: "2026-11-06"
status: "guidance"
summary: "Small reading sets for UI, APIs, services, extensions, agents, and launch work."
sources: []
repo_paths: []
tags: ["shopify", "start"]
api_versions: []
---

# Task router

Read the nearest applicable `AGENTS.md` before changing code. Start with the relevant row below, then follow only links needed by the task. Check [[01-Repository/Version Matrix]] before copying any API example.

| User intent | Implementation reading set | Main files |
|---|---|---|
| Header, footer, navigation, homepage | [[03-Storefront/UI and Design Consistency]], [[03-Storefront/Content and Navigation]], [[03-Storefront/Accessibility]] | `app/components`, `app/lib/root-layout.ts`, `app/routes/home.tsx` |
| Product cards or PDP | [[03-Storefront/Products and Variants]], [[03-Storefront/Media and Performance]], [[03-Storefront/Money and Markets]] | `ProductCard.tsx`, `routes/product.tsx`, `lib/product.ts` |
| Filters, sort, predictive search | [[03-Storefront/Collections and Search]] | `lib/collection.ts`, `lib/search.ts`, `CollectionBrowse.tsx`, `SearchDrawer.tsx` |
| Cart drawer, quantities, discounts | [[03-Storefront/Cart and Checkout]], [[06-Commerce/Discounts and Pricing]] | `lib/cart.ts`, `lib/cart-handlers.ts`, `CartDrawer.tsx` |
| Login or account history | [[03-Storefront/Customer Accounts]], [[02-Architecture/Identity and Trust Boundaries]] | `lib/customer-account.ts`, `lib/session.ts`, `routes/account.tsx` |
| Embedded admin pages | [[04-Admin/Embedded App and App Bridge]], [[04-Admin/Authentication and Sessions]] | `apps/admin/app/routes/app.*` |
| Backend GraphQL integration | [[04-Admin/GraphQL Admin API]], [[04-Admin/Rate Limits and Bulk Operations]] | authenticated server routes/jobs |
| Custom content model | [[04-Admin/Metafields and Metaobjects]], [[03-Storefront/Content and Navigation]] | definitions + queries; no definitions currently committed |
| Discounts, validation, payment/delivery rules | [[05-Extensions/Functions Architecture]], [[05-Extensions/Function Activation]] | four Function extension folders |
| Checkout/account/POS extension | [[05-Extensions/UI Extension Surfaces]], [[05-Extensions/Extension Lifecycle]] | matching `shopify.extension.toml` + source |
| Flow or events | [[05-Extensions/Flow]], [[04-Admin/Events and Webhooks]] | Flow extensions + authenticated endpoint |
| Analytics or marketing | [[03-Storefront/Analytics and Consent]], [[05-Extensions/Web Pixels]] | trackers, `ShopifyScripts`, pixel scaffold |
| Native app | [[03-Storefront/Mobile and Checkout Kit]], [[09-Playbooks/Build a Mobile Feature]] | `apps/mobile/App.tsx`, `packages/commerce` |
| Sidekick | [[07-Agents/Sidekick Extensions]] | `sidekick-data`, `sidekick-actions` |
| Buyer AI commerce | [[07-Agents/UCP and Buyer Agents]], [[07-Agents/AI Service and Tool Safety]] | `packages/ucp`, `packages/ai`, `apps/agent-service` |
| Integrate merchant services | [[06-Commerce/Service Selection]], [[09-Playbooks/Integrate an External Service]] | per-client scope; no generic production connector exists |
| Theme or Liquid | [[03-Storefront/Themes and Web Components]] | no theme in this repo; static web-component example only |

For an unfamiliar service, search `python3 shopify-vault/tools/wiki.py search "fulfillment"`. Prefer compiled notes; open the cited raw source when you need exact contract details. Before editing a GraphQL document, re-fetch the schema/reference for its **explicit** API version. A successful documentation lookup is not a successful store mutation.

## Related notes

[[01-Repository/Version Matrix]] · [[00-Start/Maintenance]]

## Repository navigation — 2026-11-22

[[01-Repository/Code Navigation and Naming]] explains the feature folders, current source names and newcomer reading order.

- [[01-Repository/WhatsApp Agent Premium Integration]] — managed Premium dashboard, evidence feed and activation boundaries.

## Premium email management — 2026-11-22

[[01-Repository/Email Agent Premium Bridge]] owns the optional hosted-agent dashboard, authenticated feed, reports, campaigns and experiments.

- [[01-Repository/Pinterest Agent Integrations]] — optional normal/premium plugins, native catalog evidence, exact approvals and Python API activation.
