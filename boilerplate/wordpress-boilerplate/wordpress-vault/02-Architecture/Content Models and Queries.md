---
title: "Content models, queries, and search"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Model content first, then bound queries and preserve WordPress visibility rules."
sources: ["post-types", "taxonomies", "wp-query", "pre-get-posts", "wpdb"]
repo_paths: ["modules/search/search.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Content models, queries, and search

Register public editorial models in a service module, with explicit labels, supports, capabilities, rewrite behavior, and REST exposure. Model classification as taxonomy when it needs shared terms/archive/filter semantics. Define metadata types and access deliberately; an admin field does not automatically imply safe public REST exposure.

Use `WP_Query` for content queries, with bounded `posts_per_page`, explicit status/type, and pagination. Request IDs only when that is sufficient; avoid work you do not consume. Disable row-count work only when pagination totals are unnecessary. Avoid unbounded nested queries and expensive meta sorting without measurement. Reset post data after secondary loops.

## Local search

`search` hooks `pre_get_posts`, `posts_search`, and `posts_orderby` on relevant main searches. It weights title/excerpt/content and optionally matches product SKU. It is not an external search index and does not rewrite every secondary query or Store API search. Respect its applicability guards and explicit ordering.

Scope `pre_get_posts` using query methods and main-query/admin guards so archives, editor requests, and independent loops do not accidentally inherit front-end filtering. Build SQL predicates with prepared values and escaped LIKE wildcards; identifiers need explicit allowlists.

## Practical integration checks

Test empty/short queries, pagination, relevance, excluded IDs, an unavailable product post type, password-protected/private/draft content, and interactions with another search plugin. Explain a no-results state accessibly. For a large catalogue, measure rows examined and query time before proposing an index/service. A custom SQL fragment that appears faster but bypasses stock/visibility/permission rules is not an acceptable optimization.

## Official sources

- [post-types](https://developer.wordpress.org/plugins/post-types/registering-custom-post-types/) · [[90-Sources/post-types]]
- [taxonomies](https://developer.wordpress.org/plugins/taxonomies/working-with-custom-taxonomies/) · [[90-Sources/taxonomies]]
- [wp-query](https://developer.wordpress.org/reference/classes/wp_query/) · [[90-Sources/wp-query]]
- [pre-get-posts](https://developer.wordpress.org/reference/hooks/pre_get_posts/) · [[90-Sources/pre-get-posts]]
- [wpdb](https://developer.wordpress.org/reference/classes/wpdb/) · [[90-Sources/wpdb]]

## Repository evidence

- [modules/search/search.php](<../../modules/search/search.php>)
