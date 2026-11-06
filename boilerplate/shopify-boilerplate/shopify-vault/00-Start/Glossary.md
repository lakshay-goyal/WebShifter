---
title: "Commerce and repository glossary"
type: "reference"
updated: "2026-11-06"
status: "guidance"
summary: "A shared vocabulary for agents and maintainers, linked to deeper notes."
sources: ["api-overview", "custom-data", "events", "agents-overview"]
repo_paths: []
tags: ["shopify", "start"]
api_versions: []
---

# Commerce and repository glossary

| Term | Meaning in this vault |
|---|---|
| Activation | Real merchant placement/enablement/resource creation after code deployment; see [[05-Extensions/Extension Lifecycle]] |
| Admin API | Merchant administration GraphQL API; not buyer catalog access; see [[04-Admin/GraphQL Admin API]] |
| App Bridge | Shopify embedded-app integration/auth/UI bridge; see [[04-Admin/Embedded App and App Bridge]] |
| App billing | Merchant charge for using an app, separate from buyer payment |
| Buyer | Customer shopping through web/native/agent; identity differs from merchant |
| Cart | Buyer line/context state and estimated amounts; not a paid order |
| Catalog | Product availability/pricing context, possibly channel/market/company-specific |
| Channel | Selling/publication context; product active status alone does not establish availability |
| Checkout | Active purchase flow with supported payment/fulfillment data and authoritative calculations |
| Checkout Kit | Native presentation/lifecycle of Shopify checkout, not a payment gateway |
| Compare-at price | Merchant merchandising price reference, not an applied discount code |
| Custom app distribution | A distribution choice with feature/plan consequences; not synonymous with every public app |
| Customer Account API | OAuth-authorized buyer profile/order access, distinct from Admin |
| Deduplication | Recognizing repeated delivery/work by the correct scoped identifier |
| Discount class | Supported product/order/shipping-related discount category for the chosen API |
| Event | Current GraphQL-oriented subscription mechanism with triggers/filters/custom payloads |
| Fulfillment order | Shopify work assignment model for fulfillment, distinct from an entire commercial order |
| Function | Bounded Wasm logic at a Shopify target, with schema-defined input/output |
| GID | Opaque GraphQL global resource ID |
| Hydrogen | Shopify commerce primitives/toolkit; current repo uses 2026-10 generation |
| ID token | App Bridge user/request JWT; formerly session token, not an API access token |
| Idempotency | Retry-safe effect under a documented operation key/contract |
| Inventory item / level | Stock identity and its location-associated quantities/states |
| Market | Targeted merchant buying experience with supported conditions/catalogs/localization |
| MCP | Tool protocol; developer docs tools, Sidekick contracts, and buyer UCP tools have different authority |
| Metafield | Typed data attached to an existing Shopify resource |
| Metaobject | Reusable structured custom entity with fields/references |
| Offline token | App API access beyond current merchant session; refresh/lifetime must follow current docs |
| Oxygen | Shopify worker-compatible hosting runtime, not a generic Node server/filesystem |
| Pixel | Sandboxed behavioral-event integration, subject to privacy/settings/activation |
| Platform profile | Agent capability/version declaration used in UCP negotiation |
| Polaris | Shopify UI system with surface/version-specific components/contracts |
| Request context | Hydrogen per-request request/market/buyer/tracking context |
| Session manager | Per-request storage interface for buyer session values; not the shared refresh coordinator |
| Selling plan | Supported purchase option configuration; recurring contract lifecycle is additional work |
| Sidekick | Merchant-facing Shopify assistant integration through data/actions extensions |
| Storefront API | Buyer-facing catalog/cart API with public/private access modes |
| Tenant | Verified client/shop installation boundary for records, secrets, jobs, and caches |
| UCP | Commerce discovery/capability protocol with its own dated versions, not an Admin API release |
| userErrors | Mutation business/input errors that must be requested/checked before success |
| Webhook | Signed/change-notification delivery with topic-specific payload and delivery semantics |
| Wiki snapshot | Dated evidence; not a guarantee that a moving source is still current |

Read [[02-Architecture/Service Map]] for how these concepts cooperate and [[00-Start/Task Router]] for implementation entry points.

## Related notes

[[02-Architecture/Service Map]] · [[00-Start/Task Router]]

## Official sources

- [api-overview](https://shopify.dev/docs/api) · [[90-Sources/api-overview]]
- [custom-data](https://shopify.dev/docs/apps/build/custom-data) · [[90-Sources/custom-data]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
- [agents-overview](https://shopify.dev/docs/agents) · [[90-Sources/agents-overview]]
