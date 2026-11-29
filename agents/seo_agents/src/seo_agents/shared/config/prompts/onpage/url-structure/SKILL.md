---
name: url-structure
description: URL structure of every crawled URL and the route manifest - lowercase, hyphens, length, depth, stop words, primary keyword in the handle, parameters, duplicate paths/content, trailing slash; platform-aware handle/slug changes always paired with a redirect, noindex on non-content Hydrogen routes. Deterministic.
kind: deterministic
order: 25
---
## What the function does (`url_structure_check.check_url_structure`)
Check name `url_structure`, requirement `url`, category technical, runs after `technical`. Every page scores its own URL;
the page that reports site-wide items also scores every live, indexable `site_pages` URL and emits the fixes once.

| Rule | Pass condition | Severity |
| --- | --- | --- |
| uppercase | the path is lowercase | minor |
| separators | hyphens, no `_`, `%20` or spaces | minor |
| non_ascii | ASCII path | minor |
| length | path <= 60 characters | minor |
| depth | <= 3 segments after the platform prefix (`/products/`, `/collections/`, `/pages/`, `/blogs/`, `/policies/` on Shopify) | minor |
| handle_length | Shopify handle <= 255 characters | major |
| stop_words | no `and, the, of, a, for, to, in` in the last segment (unless the keyword has them) | info |
| keyword_missing | the researched primary keyword's head term is in the handle (silent with only `model-hypothesis` keywords) | major |
| params | no query parameters except `page` | minor |
| duplicate_path | `/collections/x/products/y` and `/products/y` not both live | major |
| duplicate_content | not in a `site.duplicates` cluster (reported on every URL but the first) | major |
| trailing_slash | `/x` and `/x/` not both 200; the served probe gives advice `url.trailing_slash` | minor |

Fixes (`PLATFORM_URL_RULES`), only for the lowercase / separator / ASCII / stop-word rules:
- Shopify: admin_migration `url.handle` with `admin{platform: shopify, resource: product|collection|page|article|blog, handle, field: handle, value, redirect, command, mutation}`; the command holds the `productUpdate(input: {id, handle})` (or the resource's update) followed by `urlRedirectCreate(urlRedirect: {path, target})`. No edit to `routes.ts`.
- WordPress: one code change `url.redirects` appending `{from, to, status: 301}` to agency.config.json `redirects.rules` (or `context/seo/admin-migration/redirection-import.csv` with `source,target,regex,code` when the Redirection plugin is installed), and per slug an admin_migration `url.slug` (`wp post update <ID> --post_name=<slug>`) that depends on it. Without a redirect location no slug change is emitted.
- Hydrogen routes: `url.robots_noindex` (`insert_snippet`) adds `{ name: "robots", content: "noindex, follow" }` to the meta of cart, account, account/*, search and */checkout routes without robots meta; the catch-all must keep its 404 (advice `url.catchall_404` when it does not); links to `/pages/` or `/policies/` without a route give advice `url.missing_route`.
- Every other finding: one advice `url.structure` listing the URLs.

`data.urls` = `[{url, pass, findings: [{rule, severity, detail?}]}]` (the url-structure.json rows).
