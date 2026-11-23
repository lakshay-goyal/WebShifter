---
title: "Events, webhooks, and durable processing"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use the right subscription contract and build verified, deduplicated, recoverable delivery handling."
sources: ["events", "events-guide", "webhooks", "webhooks-https", "webhook-delivery", "webhook-filtering", "app-privacy"]
repo_paths: ["apps/admin/shopify.app.toml", "apps/admin/app/routes/webhooks.products.update.tsx", "apps/admin/app/routes/webhooks.app.uninstalled.tsx", "apps/admin/app/routes/webhooks.app.scopes_update.tsx"]
tags: ["shopify", "admin"]
api_versions: []
---

# Events, webhooks, and durable processing

## Actual configuration

`shopify.app.toml` uses classic webhooks for app uninstall, scope updates, and the three mandatory privacy topics. It separately uses **Events** for an active product's variant price/compare-at changes, with field-level triggers and a GraphQL-shaped payload. Both use `2026-10`. The product route logs the Event; it does not implement a general catalog synchronization service.

Events and webhooks are related delivery mechanisms with different subscription/configuration/payload contracts. Do not assume every product update is delivered by the price-filtered Event, or parse it as a classic webhook's full product object. Events configuration currently lives in app TOML; read supported objects/actions/triggers in the exact guide.

## Delivery boundary

Preserve `authenticate.webhook(request)` and signed-payload verification. Read raw request bytes exactly as required; avoid parsing/re-serializing before HMAC validation in custom endpoints. Derive shop/topic/delivery identifiers from the verified request, not a posted tenant value.

For classic webhook deduplication, distinguish `X-Shopify-Webhook-Id` delivery identity from `X-Shopify-Event-Id` shared event identity as described in the current header guide. Choose the dedup key for the consumer's intended semantics; do not conflate all events with a timestamp or resource ID. Inspect the Events contract separately.

## Production processing pattern

Persist an inbox record and durable work before acknowledging. Deduplicate under the verified shop, enqueue bounded jobs, and respond within the applicable timeout. Workers perform idempotent external writes and record progress. Handle retries, out-of-order updates, missing/deleted resources, unavailable sessions after uninstall, and poison messages. Reconcile periodically against authoritative API state.

The captured HTTPS webhook guide describes a five-second response deadline and retry behavior; recheck before operations work. Those rules are not the Flow action endpoint contract. A background Promise without a durable queue is not reliable delivery processing.

## Current gaps

There is no durable inbox/queue/dedup store. Privacy routes log full payloads; product Events logging is verbose. Minimize sensitive logs and implement cleanup for app-owned data as it grows. Uninstall currently removes sessions but is not evidence that future external records/jobs/vendors are cleaned up.

Test valid/invalid HMAC, repeated delivery, out-of-order events, job crash, destination outage, scope changes, reinstall, uninstall, privacy deletion, and reconciliation. Record actual Shopify delivery evidence before launch.

## Related notes

[[02-Architecture/Data Ownership]] · [[05-Extensions/Flow]] · [[08-Operations/Privacy and Data Lifecycle]] · [[09-Playbooks/Integrate an External Service]]

## Official sources

- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
- [events-guide](https://shopify.dev/docs/apps/build/events/get-started) · [[90-Sources/events-guide]]
- [webhooks](https://shopify.dev/docs/apps/build/webhooks) · [[90-Sources/webhooks]]
- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]
- [webhook-delivery](https://shopify.dev/docs/apps/build/webhooks/delivery-structure) · [[90-Sources/webhook-delivery]]
- [webhook-filtering](https://shopify.dev/docs/apps/build/webhooks/delivery-filtering) · [[90-Sources/webhook-filtering]]
- [app-privacy](https://shopify.dev/docs/apps/build/privacy-law-compliance) · [[90-Sources/app-privacy]]

## Repository evidence

- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
- [apps/admin/app/routes/webhooks.products.update.tsx](../../apps/admin/app/routes/webhooks.products.update.tsx)
- [apps/admin/app/routes/webhooks.app.uninstalled.tsx](../../apps/admin/app/routes/webhooks.app.uninstalled.tsx)
- [apps/admin/app/routes/webhooks.app.scopes_update.tsx](../../apps/admin/app/routes/webhooks.app.scopes_update.tsx)
