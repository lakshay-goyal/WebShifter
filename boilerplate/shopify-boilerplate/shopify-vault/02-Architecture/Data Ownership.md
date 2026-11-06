---
title: "Data ownership and synchronization"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Source-of-truth rules and safe replication across Shopify, app storage, and external services."
sources: ["gids", "custom-data", "metafields", "metaobjects", "events", "inventory-set"]
repo_paths: []
tags: ["shopify", "architecture"]
api_versions: ["2026-10"]
---

# Data ownership and synchronization

Shopify owns product/variant identities, channel availability, cart calculation, checkout/payment state, orders, inventory resources, and merchant commerce configuration. The app may own preferences, integration mappings, job state, external references, and purpose-limited derived views. External systems may be the operational master for specific inventory/catalog fields only when a client explicitly chooses that integration model.

## Define an integration contract

For each field group, record the writer, authoritative system, direction, IDs, update frequency, conflict rule, deletion rule, and reconciliation strategy. A product description rendered by Hydrogen is a read projection; updating it from both ERP and admin without ownership rules creates loops. An inventory feed must identify location/item, whether it sends absolute counts or deltas, and how concurrent changes are protected.

Use Shopify GIDs as opaque resource identifiers. Do not strip a numeric tail and assume every API accepts it. Store remote IDs under the verified tenant, with destination mappings and schema versions. A unique key such as `(shop, destination, resourceGid)` prevents cross-client collisions.

## Synchronization pattern

1. Verified Event/webhook reaches a durable inbox with deduplication key.
2. Worker loads current authoritative state when the payload is partial or ordering matters.
3. Worker transforms data using a versioned contract and least-privilege credentials.
4. Destination write is idempotent or records an operation key.
5. Persist outcome and retry only recoverable failures with backoff.
6. Reconciliation compares current Shopify state with the external projection and repairs gaps.

Events may arrive late or out of order; webhook retries do not make the integration exactly-once. A database outbox is useful when an app transaction must schedule a durable side effect. Do not promise atomicity across Shopify, your database, and an external service.

## Custom data choice

Metafields attach typed values to existing Shopify resources; metaobjects model reusable structured entities. Keep small buyer-readable merchandising facts in Shopify custom data when appropriate. Keep secrets and high-volume job/audit records in server storage. Public Storefront access must be deliberately configured; app-owned or customer-private data does not become public just because an agent wants it.

Privacy deletion must propagate to all derived copies, job payloads, vendors, logs, and backups under the chosen retention policy. Avoid retaining full Shopify payloads by default.

## Related notes

[[04-Admin/Events and Webhooks]] · [[04-Admin/Metafields and Metaobjects]] · [[09-Playbooks/Integrate an External Service]] · [[08-Operations/Privacy and Data Lifecycle]]

## Official sources

- [gids](https://shopify.dev/docs/api/usage/gids) · [[90-Sources/gids]]
- [custom-data](https://shopify.dev/docs/apps/build/custom-data) · [[90-Sources/custom-data]]
- [metafields](https://shopify.dev/docs/apps/build/custom-data/metafields) · [[90-Sources/metafields]]
- [metaobjects](https://shopify.dev/docs/apps/build/custom-data/metaobjects) · [[90-Sources/metaobjects]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
- [inventory-set](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/inventorySetQuantities) · [[90-Sources/inventory-set]]
