# Search block

Improves front-end search relevance, limits search to the right post types and
can apply the same weighting to wp-admin. It is safe for WooCommerce product
catalogues and does not replace WooCommerce's own search internals.

## What it owns

- `pre_get_posts` — post-type limits, excluded IDs and short-query handling.
- `posts_search` — prepared title/excerpt/content search clause, plus SKU search
  when WooCommerce is active.
- `posts_orderby` — weighted relevance order.
- Filters `agency_search_apply`, `agency_search_sql`, `agency_search_orderby`.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `post_types` | array | `["post","page","product"]` | Front-end search post types. Types that are not registered are ignored. |
| `exclude_ids` | array | `[]` | IDs removed from front-end search results. |
| `min_length` | integer | `2` | Queries shorter than this return no results; `0` allows any length. |
| `weight_title` | integer | `10` | Score added for a title match. |
| `weight_content` | integer | `1` | Score added for a content match. |
| `weight_excerpt` | integer | `2` | Score added for an excerpt match. |
| `admin_search` | boolean | `false` | Apply the search SQL and weighting to the main wp-admin search. |
| `order_by_relevance` | boolean | `true` | Order by weighted score, then date. Explicit `orderby` arguments are respected. |
| `search_everything` | boolean | `false` | Skip the post-type limit and use every publicly searchable type on the front end. |

## Preset

| Preset | Behaviour |
| --- | --- |
| `default` | Posts, pages and products; title > excerpt > content weighting. |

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
