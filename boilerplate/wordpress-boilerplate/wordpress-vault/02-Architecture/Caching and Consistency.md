---
title: "Caching and cross-service consistency"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Treat cache keys, privacy, invalidation, and scheduler reliability as one design."
sources: ["transients", "object-cache", "optimization"]
repo_paths: ["modules/performance/performance.php", "modules/cdn/cdn.php", "modules/headless/headless.php", "modules/crm-webhooks/crm-webhooks.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Caching and cross-service consistency

| Layer | Responsibility | Invalidated by |
|---|---|---|
| PHP/request cache | Reuse work within a request | Request end |
| Persistent object cache | Cache WordPress objects/derived data | Object APIs and explicit application invalidation |
| Transients | Expiring derived values | Expiry, eviction, explicit delete |
| Full-page cache/CDN | Public HTML and assets | Purges, versions, TTL, provider rules |
| Optional headless frontend | Content/API-derived page cache | Verified revalidation handler and tag/path mapping |

A transient can disappear before its nominal expiry, so every read requires a regeneration path. Persistent object caching needs an actual backend/drop-in; the `performance` module does not install Redis or a full-page cache. A header or tag emitted at the origin is only useful if the host/CDN consumes it.

## Local service choreography

A publish can affect rendered content, home/archive listings, SEO, navigation, edge cache, headless caches, and CRM events. `cdn` queues purge jobs; `headless` uses non-blocking signed HTTP; `crm-webhooks` schedules delivery. Those mechanisms have different durability/retry characteristics. Verify the job runner and receiving endpoint instead of assuming the save hook completes every downstream update.

Cache public representations with explicit dimensions (URL/query, locale, representation, and any other content-changing inputs). Bypass drafts, previews, sessions, account/order/cart/checkout, password-protected content, and personal responses at every caching layer. Origin guards do not repair an already-cached response at the edge.

Use [[08-Operations/Cache Policy]] for the verification matrix and [[01-Repository/Consistency Register]] for known tag/asset-version mismatches. Failures should yield bounded staleness, observable retries where implemented, and no cross-user data exposure.

## Official sources

- [transients](https://developer.wordpress.org/apis/transients/) · [[90-Sources/transients]]
- [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/) · [[90-Sources/object-cache]]
- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]

## Repository evidence

- [modules/performance/performance.php](<../../modules/performance/performance.php>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
