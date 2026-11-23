---
title: "Observability, failure handling, and recovery"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Correlate requests and jobs without logging secrets; recover from stale or ambiguous commerce state."
sources: ["webhooks-https", "flow-auth", "admin-rate-limits", "idempotency", "agent-checkout", "app-security"]
repo_paths: ["apps/agent-service/src/server.ts", "apps/admin/app/routes/webhooks.products.update.tsx", "docs/activation.md"]
tags: ["shopify", "operations"]
api_versions: []
---

# Observability, failure handling, and recovery

## Signals

Track operation/route name, verified shop key in a privacy-conscious form, request/delivery/job correlation, duration, sanitized error class, GraphQL cost/throttle state, retry count, destination, and outcome. Monitor queue age, failed messages, webhook/action response latency, API failures, cache behavior, and deployment version. Do not log complete headers, credentials, customer payloads, cart secrets, or model transcripts by default.

A green health endpoint only proves that process route responded. The current AI shell's `/health` says it is not configured; it is not evidence that models, tools, databases, Shopify credentials, or checkout work.

## Recovery patterns

| Failure | Response |
|---|---|
| API throttle/transient network | Bounded backoff/jitter, obey applicable retry header, preserve progress |
| Missing scope/revoked install | Stop privileged work, surface actionable reconnect/grant path |
| Invalid mutation input | Preserve user intent, show actual userErrors, avoid blind retry |
| Webhook/Flow duplicate | Durable idempotent processing by documented consumer key |
| Out-of-order product/order update | Read current authoritative state or compare supported version/timestamp semantics |
| Destination outage | Durable retries, failure queue, operator visibility, reconciliation |
| Ambiguous payment/refund timeout | Reconcile supported operation/resource state before reissuing |
| Expired cart/checkout | Explain, refresh/recreate with supported flow and reapproval if needed |
| Bad Function release | Disable/restore owning resource and app version/configuration |
| Wrong mock production mode | Check bindings/domain/mode, redeploy verified real-store configuration |

## Runbook requirements

For each integration, document owner, dashboard/log location, alert thresholds, retry policy, replay procedure, reconciliation command, credential rotation, data deletion, and rollback. Replaying an event must not duplicate a financial or external side effect. Keep response examples sanitized and source/version-specific.

Test recovery by injecting a meaningful failure in a test environment: crash after durable ingest, fail a destination, throttle a job, revoke access, repeat a request, and roll back a rule. Record actual state after recovery. Do not declare eventual consistency merely because a retry loop exists.

## Related notes

[[04-Admin/Events and Webhooks]] · [[08-Operations/Environments and Deployment]] · [[09-Playbooks/Integrate an External Service]]

## Official sources

- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]
- [flow-auth](https://shopify.dev/docs/apps/build/flow/actions/endpoints) · [[90-Sources/flow-auth]]
- [admin-rate-limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits) · [[90-Sources/admin-rate-limits]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]
- [agent-checkout](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp) · [[90-Sources/agent-checkout]]
- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]

## Repository evidence

- [apps/agent-service/src/server.ts](../../apps/agent-service/src/server.ts)
- [apps/admin/app/routes/webhooks.products.update.tsx](../../apps/admin/app/routes/webhooks.products.update.tsx)
- [docs/activation.md](../../docs/activation.md)
