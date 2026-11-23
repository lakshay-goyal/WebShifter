---
title: "Playbook — integrate an external service"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "A durable tenant-isolated contract for ERP, CRM, warehouse, search, marketing, and automation."
sources: ["events", "webhooks-https", "flow-auth", "admin-rate-limits", "app-privacy", "functions-network"]
repo_paths: ["apps/admin/shopify.app.toml", "docs/activation.md"]
tags: ["shopify", "playbooks"]
api_versions: []
---

# Playbook — integrate an external service

## Discovery

Choose the client's actual service and read official versioned docs. Record business owner, field authority, scopes/consent, IDs, authentication/rotation, request limits, webhooks/signatures, schema, retention/deletion, billing/cost, and operational support. Do not ask the user for information already available in the authorized repo/source context.

## Contract

Define source-of-truth fields, direction, mapping, update/ordering rules, idempotency, retry/backoff, dead-letter handling, reconciliation, schema migration, and uninstall/cleanup. Store credentials and mappings per verified installation. External customer/order IDs need both tenant and destination context.

## Implementation

Use verified Shopify Events/webhooks or Flow requests as appropriate, persist durable inbox/outbox work, and return the correct timely response. Workers validate and load authoritative current state where needed, transform a versioned payload, and write idempotently. Separate retryable errors from validation/auth failures. Never treat webhook delivery as exactly-once.

Do not block checkout/storefront rendering on nonessential CRM/email/AI work. A Function network exception is not permission to call arbitrary services from every target. If checkout truly needs external data, design the permitted precomputation/fetch target, availability/failure policy, and merchant eligibility explicitly.

## Privacy and approval

Minimize personal data, preserve consent/purpose, propagate deletion/unsubscribe, redact logs, and define vendor retention. Require authorized approval for sensitive Shopify or external writes. Tool/model output cannot override merchant/buyer authorization.

## Verification

Test valid delivery, bad signature, cross-shop denial, duplicate/out-of-order update, stale resource, destination timeout, throttling, crash/restart, partial batch, uninstall, privacy request, and reconciliation. Observe both Shopify and destination state. Record a rollback that stops writes without losing recoverable work.

Persist the selected service docs as new immutable raw sources in an appropriately expanded, explicitly authorized source catalog/workflow; current capture tooling intentionally accepts Shopify documentation only. Update the service note, architecture/data ownership, index, and log.

## Related notes

[[02-Architecture/Data Ownership]] · [[04-Admin/Events and Webhooks]] · [[06-Commerce/Service Selection]] · [[08-Operations/Observability and Recovery]]

## Official sources

- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]
- [flow-auth](https://shopify.dev/docs/apps/build/flow/actions/endpoints) · [[90-Sources/flow-auth]]
- [admin-rate-limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits) · [[90-Sources/admin-rate-limits]]
- [app-privacy](https://shopify.dev/docs/apps/build/privacy-law-compliance) · [[90-Sources/app-privacy]]
- [functions-network](https://shopify.dev/docs/apps/build/functions/network-access) · [[90-Sources/functions-network]]

## Repository evidence

- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
- [docs/activation.md](../../docs/activation.md)
