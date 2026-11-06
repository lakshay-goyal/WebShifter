---
title: "Rate limits, pagination, and bulk operations"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Design per-shop throughput with query cost, cursors, backoff, and durable import/export jobs."
sources: ["admin-rate-limits", "limits", "pagination", "bulk-queries", "bulk-imports", "storefront-api"]
repo_paths: []
tags: ["shopify", "admin"]
api_versions: ["2026-10"]
---

# Rate limits, pagination, and bulk operations

## Admin calculated cost

GraphQL Admin throttling is per app/store combination. Inspect `extensions.cost`, requested/actual query cost, and throttle status. Bucket/restore capacity depends on plan and current platform policy; do not hardcode a throughput promise. The captured guide sets a 1,000-point requested single-query ceiling. Shrink connection pages and nested selections before adding more retries.

Many input arrays have a 250-item ceiling. Connection pagination and overall deep-pagination limits are separate rules. Cursor pagination uses returned `pageInfo`/edges; page size must suit field cost and related-record complexity, not just the largest allowed number. A query can be under its requested cost limit yet fail for expensive nested work.

## Retry discipline

Use bounded exponential backoff with jitter for recoverable transport/throttle failures, obey applicable retry headers, and persist resumable progress. Maintain separate per-shop budgets and fair queueing. Do not retry authorization, validation, or userErrors blindly. A mutation timeout may have committed remotely; use supported idempotency or reconciliation before reissuing.

The Storefront API has different buyer-traffic and abuse protections. Do not copy an Admin requests-per-second model to storefront traffic or assume all private-no-buyer requests have independent buyer buckets.

## Bulk workflow

Bulk queries suit large Admin data exports and produce asynchronous results, commonly JSONL. Bulk imports use the documented staged upload and mutation flow. Read the exact version's operation concurrency, file, query, and mutation limitations before implementation; historical blanket “one operation per shop” assumptions may be stale.

Persist operation IDs and states; poll or consume completion signals as documented; stream/parse results safely; handle partial failures and expired result URLs. Do not load an unbounded export into a request handler's memory or return customer exports to browser code by default. Store artifacts under tenant-specific access controls and retention policy.

## Verification and metrics

Measure requested/actual cost, restore status, job backlog, page latency, retries, failed records, and reconciliation gaps. Test large shops, invalid IDs, interrupted downloads, partially failed imports, resume after process restart, and uninstall during a job. No bulk job infrastructure exists in this scaffold yet.

## Related notes

[[04-Admin/GraphQL Admin API]] · [[04-Admin/Events and Webhooks]] · [[08-Operations/Performance Plan]]

## Official sources

- [admin-rate-limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits) · [[90-Sources/admin-rate-limits]]
- [limits](https://shopify.dev/docs/api/usage/limits) · [[90-Sources/limits]]
- [pagination](https://shopify.dev/docs/api/usage/pagination-graphql) · [[90-Sources/pagination]]
- [bulk-queries](https://shopify.dev/docs/api/usage/bulk-operations/queries) · [[90-Sources/bulk-queries]]
- [bulk-imports](https://shopify.dev/docs/api/usage/bulk-operations/imports) · [[90-Sources/bulk-imports]]
- [storefront-api](https://shopify.dev/docs/api/storefront/2026-10) · [[90-Sources/storefront-api]]
