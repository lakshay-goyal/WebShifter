---
title: "REST consumption, pagination, and payloads"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Fetch bounded representations and avoid expensive N+1 requests or private-response caching."
sources: ["rest-pagination", "rest-global", "rest-schema"]
repo_paths: ["modules/headless/headless.php", "modules/search/search.php"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# REST consumption, pagination, and payloads

Collection clients must request bounded pages and handle pagination metadata. `_fields` can reduce the response representation; `_embed` can include related resources when that avoids a burst of follow-up requests. Verify actual endpoint support and response shape, especially on custom routes: custom handlers do not automatically implement every collection behavior of core controllers.

## Client design

Choose needed fields, page size, ordering, locale, auth context, and freshness policy. Cancel stale UI requests where appropriate and represent empty/error/loading states. Do not concatenate all pages during a normal page render. Avoid blindly embedding large media/author graphs when a small card needs only an ID/title/image.

Separate public and authenticated requests in cache keys or bypass caching for sensitive results. Never reuse a server-wide authenticated fetch result across users. A successful response with filtered/omitted fields should not be misinterpreted as a complete entity for updates.

## Local considerations

The headless module's menus/blocks routes are bespoke payloads, not drop-in replacements for every `/wp/v2` endpoint. Nested blocks are flattened by the current endpoint. The search service affects selected WordPress main searches; it does not guarantee identical REST relevance. Expose pagination headers through CORS only when browser clients need them.

Test first/last/out-of-range pages, empty results, field filtering, embeds, authorization failures, and browser CORS. Use the official reference for exact endpoint arguments; do not invent query fields because another API accepts them.

## Official sources

- [rest-pagination](https://developer.wordpress.org/rest-api/using-the-rest-api/pagination/) · [[90-Sources/rest-pagination]]
- [rest-global](https://developer.wordpress.org/rest-api/using-the-rest-api/global-parameters/) · [[90-Sources/rest-global]]
- [rest-schema](https://developer.wordpress.org/rest-api/extending-the-rest-api/schema/) · [[90-Sources/rest-schema]]

## Repository evidence

- [modules/headless/headless.php](<../../modules/headless/headless.php>)
- [modules/search/search.php](<../../modules/search/search.php>)
