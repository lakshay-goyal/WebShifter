---
title: "Cache policy and invalidation tests"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Define safe cacheable representations and verify both origin and edge behavior."
sources: ["transients", "object-cache", "optimization"]
repo_paths: ["modules/performance/performance.php", "modules/cdn/cdn.php", "modules/headless/headless.php"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Cache policy and invalidation tests

## Cache matrix

| Surface | Policy to implement/verify |
|---|---|
| Anonymous published marketing HTML | Cache only with correct locale/query/representation dimensions |
| Versioned public assets | Long-lived caching with deployment invalidation strategy |
| Preview/draft/password-protected content | Bypass shared cache; verify actual object permissions |
| Logged-in/admin/editor | Bypass shared public HTML cache |
| Cart/checkout/account/order/payment | Never share buyer-specific responses |
| Forms page | Consider token lifetime versus HTML TTL; POST/result must not be replayed from cache |
| REST public content | Explicit representation and query dimensions; own invalidation |
| Authenticated REST, diagnostics, AI | Private/no-store as appropriate; no shared cross-user result |
| Redirects/404/maintenance | Respect intended status/expiry and verify CDN policy |

## Local wiring

The performance module supplies conservative headers for eligible requests; inspect full guards and actual response. CDN bypass cookies need matching edge rules. Headless and CDN use different default tag vocabularies (`type-*` versus `post-type-*`), so they do not form one automatic provider contract. Configure mapping explicitly.

## Test a content change

Fetch anonymous cold and warm responses. Change content on staging and check the singular page, homepage, archive, related cards, navigation, sitemap, and optional headless frontend. Observe job execution/receiver logs and provider cache state. Then test unpublish/delete/slug/locale/media changes; a publish-only happy path misses common stale-content cases.

For privacy, use two isolated sessions and compare personalized outputs. Inspect headers at both origin and public CDN. A correct origin header after PHP runs cannot prevent a misconfigured edge from serving an older cached response. Document emergency purge and bounded-staleness repair procedures.

## Official sources

- [transients](https://developer.wordpress.org/apis/transients/) · [[90-Sources/transients]]
- [object-cache](https://developer.wordpress.org/reference/classes/wp_object_cache/) · [[90-Sources/object-cache]]
- [optimization](https://developer.wordpress.org/advanced-administration/performance/optimization/) · [[90-Sources/optimization]]

## Repository evidence

- [modules/performance/performance.php](<../../modules/performance/performance.php>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)
