---
title: "Headless delivery, previews, and revalidation"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Enable a decoupled frontend only with an explicit auth, content, cache, and failure contract."
sources: ["rest-auth", "rest-routes", "rest-global"]
repo_paths: ["modules/headless/headless.php", "modules/headless/README.md"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Headless delivery, previews, and revalidation

Headless delivery is optional. The module adds exact-origin CORS, menus/blocks reads, preview links, cache tags, signed revalidation, and optional public frontend redirection. It does not provision Next.js/Expo, implement a receiver, authenticate previews, or make the native theme obsolete automatically.

## Contracts agents must preserve

Published content can be public, while private/draft/password-protected content needs deliberate permission tests. The current blocks endpoint checks public visibility or `edit_post`, then serializes allowlisted block names and stored attributes. Flattened nesting changes rendering semantics; do not assume it round-trips a complete block tree. See the password-protected-content question in [[01-Repository/Consistency Register]].

Allowed origins match scheme/host/port; browser credentials are opt-in. Direct clients are unaffected by CORS. Revalidation sends HMAC-SHA256 over `timestamp + "." + rawBody` with `X-Agency-Timestamp`/`X-Agency-Signature`. The frontend must verify freshness/signature and map paths/tags using its actual framework version.

Preview links contain IDs/slugs/query flags, not a secret or authentication grant. Authenticate editors server-side and avoid caching private preview output. Never reuse the revalidation secret as a browser preview token.

## Reliability and SEO

Non-blocking revalidation does not establish delivery or retries. Monitor the receiver and define repair for missed invalidation. Disabling WordPress's public frontend also affects feeds/sitemaps/search; design their replacement first.

Test allowed/disallowed preflight in a browser, anonymous/private reads, preview authentication, tampered/stale signatures, publish/update/unpublish/slug changes, and cache refresh. A native frontend remains the default until there is a concrete need for the added runtime.

## Official sources

- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]
- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]
- [rest-global](https://developer.wordpress.org/rest-api/using-the-rest-api/global-parameters/) · [[90-Sources/rest-global]]

## Repository evidence

- [modules/headless/headless.php](<../../modules/headless/headless.php>)
- [modules/headless/README.md](<../../modules/headless/README.md>)
