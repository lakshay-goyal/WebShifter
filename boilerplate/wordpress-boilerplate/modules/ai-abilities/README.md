# AI Abilities block

Typed, permissioned abilities for the WordPress **Abilities API**, plus a guarded
REST mirror for WordPress versions that do not ship `wp_register_ability()` yet.

The block owns:

- registration of an `agency` ability category and four read abilities;
- two read-only product catalog abilities when WooCommerce is active;
- one optional draft-creation ability;
- permission checks, rate limiting and per-post read checks;
- a fallback `agency/v1/ai/*` REST namespace with the same permission model;
- an admin notice when the Abilities API is unavailable.

It does not expose SQL, user records, options, secrets or arbitrary post meta.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Register abilities and fallback routes. |
| `expose_site_info` | boolean | `true` | Register `agency/site-info`. |
| `expose_content_summary` | boolean | `true` | Register `agency/content-summary`. |
| `expose_search` | boolean | `true` | Register `agency/search-content`. |
| `expose_post_reader` | boolean | `true` | Register `agency/read-post`. |
| `expose_commerce` | boolean | `true` | Register `agency/search-products` and `agency/get-product` when WooCommerce is active. |
| `required_capability` | string | `edit_posts` | Capability required by every ability and REST route. |
| `rate_limit` | integer | `30` | Executions per window and client IP (1–300). |
| `rate_window` | integer | `60` | Fixed rate-limit window in seconds (minimum 10). |
| `max_results` | integer | `10` | Hard result cap for search (1–50). |
| `allow_write` | boolean | `false` | Register `agency/create-draft`, which can only create drafts. |

Every setting is read through `agency_config('ai-abilities', '<key>')`. The
`rate_limit` and `rate_window` values are passed to `agency_rate_limit()`.

## Presets

| Preset | Intended use | Behaviour |
| --- | --- | --- |
| `readonly` | Default safe exposure | All read abilities, no writes. |
| `assistant` | Editorial assistant | Reads plus draft creation, 60 requests/minute, 20 search results. |
| `admin` | Trusted operator | All abilities, `manage_options`, 120 requests/minute. |

## Ability schemas

All abilities use the `agency` category and the configured
`required_capability` in their permission callback.

### `agency/site-info`

Input: `{}` (object, no additional properties).

Output:

```json
{
  "name": "string",
  "description": "string",
  "url": "uri",
  "locale": "string",
  "timezone": "string",
  "theme": { "name": "string", "stylesheet": "string" },
  "woocommerce": "boolean",
  "counts": { "<public post type>": "integer" }
}
```

Only published counts are returned. No users, options or secrets.

### `agency/content-summary`

Input: `{ "post_id": integer }`.

Output: `{ id, type, title, excerpt, word_count, status, modified }`.

The post must be publicly viewable, or the current user must have
`read_post` for it.

### `agency/search-content`

Input: `{ "query": string, "post_type"?: string, "limit"?: integer }`.

Output: `{ query, count, items: [{ id, title, url, excerpt }] }`.

Search is limited to published, public, non-password-protected posts and is
capped by `max_results`.

### `agency/read-post`

Input: `{ "post_id": integer }`.

Output: `{ id, type, title, content, excerpt, status, url, meta }`.

`content` is shortcode-stripped and tag-stripped. `meta` is an object whose keys
come only from `apply_filters('agency_ai_meta_allowlist', [], $post)`. The
default allowlist is empty. Only scalar meta values are returned, always as
strings. Add specific keys in a small must-use plugin or theme-independent
integration file; never return all metadata.

### `agency/search-products` (WooCommerce only)

Input: `{ "query": string, "limit"?: integer }`. The query is trimmed and cut
to 100 characters. `limit` is 1–20 and defaults to 6.

Output: `{ query, count, items: [{ id, name, url, price, regular_price,
sale_price, currency, in_stock, image, sku, short_description }] }`.

It reuses the storefront search from the `commerce` module when that module is
on. Otherwise it calls `wc_get_products()`. Only published products that are
visible in search and have no password are returned. Prices are numbers, or
`null` when empty. `short_description` is plain text, at most 300 characters.

### `agency/get-product` (WooCommerce only)

Input: `{ "id"?: integer, "slug"?: string }`. Pass one of them.

Output: the search fields plus `slug, type, description, on_sale,
stock_status, stock_quantity, average_rating, review_count, categories,
attributes, variation_count, variations`.

`description` is plain text, at most 2,000 characters. `attributes` lists
visible attributes and attributes used for variations. `variations` holds at
most 25 entries of `{ id, attributes, price, in_stock, sku }`;
`variation_count` is the real total. Drafts, private, hidden,
password-protected products and single variations return a 404 `WP_Error`.

Both product abilities are read tools: `readonly` is true, `destructive` is
false and `idempotent` is true. This follows the Shopify tool policy: catalog
reads need no approval. There are no cart, checkout, order or payment
abilities. Product data is public, but the abilities still use
`required_capability` like every other ability in this module, so an MCP
client needs a logged-in user with that capability.

The mapping lives in `src/commerce-abilities.php` and has no WordPress calls.
Test it with `php modules/ai-abilities/tests/commerce-abilities-tests.php`.

### `agency/create-draft` (only when `allow_write` is true)

Input: `{ "title": string, "content"?: string, "excerpt"?: string, "post_type"?: string }`.

Output: `{ id, status: "draft", type, edit_url }`.

The status is forced to `draft`. There is no publish capability path, no status
input and no arbitrary meta input. The user must have the post type's
`edit_posts` capability in addition to the configured ability capability.

## Fallback REST routes

Registered only when the matching `expose_*` setting is on. All require the
configured capability and are rate-limited with the same buckets as the
abilities.

| Method | Route | Ability equivalent |
| --- | --- | --- |
| `GET` | `/wp-json/agency/v1/ai/site-info` | `agency/site-info` |
| `GET` | `/wp-json/agency/v1/ai/content-summary?post_id=` | `agency/content-summary` |
| `GET` | `/wp-json/agency/v1/ai/search?query=&post_type=&limit=` | `agency/search-content` |
| `GET` | `/wp-json/agency/v1/ai/post?post_id=` | `agency/read-post` |
| `GET` | `/wp-json/agency/v1/ai/products?query=&limit=` | `agency/search-products` |
| `GET` | `/wp-json/agency/v1/ai/product?id=` or `?slug=` | `agency/get-product` |
| `POST` | `/wp-json/agency/v1/ai/drafts` | `agency/create-draft` |

The fallback is read-only unless `allow_write` is enabled. Authentication is
required; use an Application Password or a logged-in session.

## Hooks

| Hook | Type | Purpose |
| --- | --- | --- |
| `agency_ai_meta_allowlist` | filter | Return the exact post-meta keys `agency/read-post` may read. |
| `agency_ai_abilities_registered` | action | Runs after ability registration with this plugin instance. |
| `agency_log` | action | Receives rate-limit and registration diagnostics. |

## Security model

- Every ability and route checks `current_user_can(required_capability)`.
- Draft creation additionally checks the post type's `edit_posts` capability.
- Reads are constrained to publicly viewable posts or `read_post`.
- Search only returns published, public, non-password-protected content.
- Product abilities only return published, catalog-visible products and never
  change carts, orders or payments.
- No SQL is accepted or executed. No arbitrary meta, options, users, secrets or
  filesystem access is exposed.
- Rate limiting is transient-backed per client IP and ability bucket.
- The admin notice is shown only to `manage_options` users.

## Operational notes

1. Prefer WordPress 6.9+ with the Abilities API for MCP clients.
2. On older WordPress, use the REST fallback and keep `required_capability` at
   `edit_posts` or stricter.
3. Start with the `readonly` preset. Only enable `allow_write` for a dedicated
   editorial agent account.
4. Use a dedicated WordPress user with the minimum role and an Application
   Password; do not reuse an administrator's browser session.
5. Watch `agency_log` output in staging to confirm rate limits and denied reads.

Direct content reads also enforce post passwords: the caller must satisfy the post password or have `edit_post` for that post, in addition to the endpoint capability. Published protected content is never treated as an unrestricted public read.
