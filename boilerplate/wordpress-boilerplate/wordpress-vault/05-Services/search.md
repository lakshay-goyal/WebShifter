---
title: "Search service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Weighted title, excerpt and content relevance for front-end search, post-type and exclusion limits, short-query handling and optional admin search improvements."
sources: ["wp-query"]
repo_paths: ["modules/search/module.json", "modules/search/README.md", "modules/search/search.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Search service

## Responsibility and activation

Weighted title, excerpt and content relevance for front-end search, post-type and exclusion limits, short-query handling and optional admin search improvements.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show search` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `post_types` | array | `["post", "page", "product"]` |  | Post types included in front-end search. Missing types (for example product without WooCommerce) are ignored. |
| `exclude_ids` | array | `[]` |  | Post or page IDs removed from search results, useful for legal, thank-you or internal pages. |
| `min_length` | integer | `2` | minimum=0 | Queries shorter than this many characters return no results. Set 0 to allow any query. |
| `weight_title` | integer | `10` | minimum=0 | Relative relevance score for a title match. |
| `weight_content` | integer | `1` | minimum=0 | Relative relevance score for a content match. |
| `weight_excerpt` | integer | `2` | minimum=0 | Relative relevance score for an excerpt match. |
| `admin_search` | boolean | `false` |  | Apply the same weighted relevance to the main search in wp-admin. |
| `order_by_relevance` | boolean | `true` |  | Order results by weighted relevance before date. Explicit orderby/order query arguments are respected. |
| `search_everything` | boolean | `false` |  | Ignore the post_types list and search every post type that is publicly searchable. Admin search is never post-type limited. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Weighted main-query search is not a separate search index and does not own every REST/Store API query. Respect content/product visibility. See [[02-Architecture/Content Models and Queries]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test short/no results, explicit ordering, pagination, excluded IDs, private/password-protected content, SKU and optional Woo absence. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Improves front-end search relevance, limits search to the right post types and
can apply the same weighting to wp-admin. It is safe for WooCommerce product
catalogues and does not replace WooCommerce's own search internals.

## What it owns

- `pre_get_posts` — post-type limits, excluded IDs and short-query handling.
- `posts_search` — prepared title/excerpt/content search clause, plus SKU search
  when WooCommerce is active.
- `posts_orderby` — weighted relevance order.
- Filters `agency_search_apply`, `agency_search_sql`, `agency_search_orderby`.

## How relevance works

The score is computed in SQL, not by loading posts:

```text
(title LIKE %term%     × weight_title)
+ (excerpt LIKE %term% × weight_excerpt)
+ (content LIKE %term% × weight_content)
```

Results are ordered by score descending, then by post date descending. The
`posts_search` clause is prepared with `$wpdb->prepare()` and `$wpdb->esc_like()`;
the only column and table names in the SQL are hard-coded WordPress names. No
request value is interpolated into SQL.

When WooCommerce is active, an `EXISTS` subquery also matches the `_sku` product
meta key. The `product` post type can be included in `post_types` (it is present
by default) even when WooCommerce is not installed — missing post types are
quietly skipped.

## Behaviour details

- Only the **main** search query is changed. Secondary queries, related posts and
  REST queries with their own `s` parameter are untouched.
- Front-end searches use `post_type` from `post_types` unless `search_everything`
  is true. Admin searches are never restricted by `post_types`.
- `exclude_ids` applies to front-end searches only, so administrators can still
  find excluded pages in wp-admin.
- A query shorter than `min_length` returns no results (via `post__in => [0]`)
  rather than scanning the whole table or showing everything.
- Explicit `orderby`/`order` arguments are left alone; the block only supplies
  relevance ordering when the query has no explicit order. `orderby=relevance` is
  treated as an opt-in.
- Filters:
  - `agency_search_apply` — return `false` to skip this block for a query.
  - `agency_search_sql` — append prepared conditions to the search clause.
  - `agency_search_orderby` — replace the final score expression.

## WooCommerce compatibility

WooCommerce remains responsible for its product visibility, stock and price
queries. This block only adds product SKU matching to the search predicate and
ranks matches. It does not alter `wc_get_products()`, the Store API, or
WooCommerce's own layered-nav filters. If a Woo extension adds custom search
clauses through `posts_search`, keep its filter priority lower than this block
(this block uses priority 1) so its clause is appended after the prepared base
clause.

## Operational notes

- `search_everything` can surface unexpected post types if another plugin
  registers public searchable types. Prefer the explicit `post_types` list.
- Relevance weights are non-negative integers. Setting all weights to `0` still
  leaves date ordering intact.
- Short-query behaviour is deliberate: it prevents one-character searches from
  becoming expensive and low-quality. Document it in client-facing copy if the
  site exposes search prominently.
- No custom tables, options or cron jobs are created.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `pre_get_posts` | 33 |
| `add_filter` | `posts_search` | 34 |
| `add_filter` | `posts_orderby` | 35 |

## Official sources

- [wp-query](https://developer.wordpress.org/reference/classes/wp_query/) · [[90-Sources/wp-query]]

## Repository evidence

- [modules/search/module.json](<../../modules/search/module.json>)
- [modules/search/README.md](<../../modules/search/README.md>)
- [modules/search/search.php](<../../modules/search/search.php>)
