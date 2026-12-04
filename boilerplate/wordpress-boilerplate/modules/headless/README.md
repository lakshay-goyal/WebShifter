# Headless Delivery block

Owns the WordPress side of a decoupled front end: exact-origin CORS, menu and
block delivery, preview links, cache tags, signed revalidation and optional
front-end disabling.

Safe default: disabled. When enabled, only the exact origins listed in
`allowed_origins` receive CORS headers.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Master switch for all headless behaviour. |
| `allowed_origins` | array | `["http://localhost:3000"]` | Exact browser origins allowed on REST responses. |
| `allow_credentials` | boolean | `false` | Send `Access-Control-Allow-Credentials: true` for allowed origins. |
| `expose_menus` | boolean | `true` | Register `GET /wp-json/agency/v1/menus`. |
| `expose_blocks` | boolean | `true` | Register `GET /wp-json/agency/v1/blocks`. |
| `preview_url` | string | `""` | Front-end preview route. |
| `storefront_base_url` | string | `""` | Public `https://` origin of the storefront, no path, query or fragment. Env: `AGENCY_HEADLESS_STOREFRONT_BASE_URL`. |
| `enable_preview` | boolean | `true` | Rewrite WordPress preview links when `preview_url` is set. |
| `revalidate_url` | string | `""` | Front-end webhook that receives signed revalidation JSON. |
| `revalidate_secret` | string | `""` (sensitive) | HMAC-SHA256 secret. Env: `AGENCY_HEADLESS_REVALIDATE_SECRET`. |
| `revalidate_on_save` | boolean | `true` | Send signed, non-blocking revalidation on published saves. |
| `cache_tags` | boolean | `true` | Include cache tags in revalidation and `X-Agency-Cache-Tags`. |
| `disable_frontend` | boolean | `false` | Redirect anonymous front-end requests, or 404 when no preview URL. |

`revalidate_secret` is sensitive and read through
`agency_setting('headless', 'revalidate_secret')`, so
`AGENCY_HEADLESS_REVALIDATE_SECRET` overrides the manifest value. Never commit
the secret; put it in the site environment.

`storefront_base_url` tells product feeds where shoppers really land. Read it
with `\Agency\Headless\Plugin::storefrontBaseUrl()`. It returns `''` when
`enabled` is off, the value is unset, or the value is not a bare `https://`
origin (`http://`, a path, a query, a fragment or credentials are ignored). The
Pinterest catalog feed uses it to swap each product link's scheme, host and
port, keeping the path and query.

## Presets

| Preset | Behaviour |
| --- | --- |
| `default` | Disabled with localhost as the only allowed origin. |
| `strict` | No credentialed CORS, menus exposed, blocks hidden, signed revalidation kept on. |

## CORS

- Only exact origins from `allowed_origins` are matched. Scheme, host and port
  must match after normalisation. Wildcards (`*`) and `null` origins are ignored.
- `Access-Control-Allow-Credentials` is sent **only** when
  `allow_credentials` is true and the origin matched exactly. `*` is never
  combined with credentials.
- `OPTIONS` preflight from an allowed origin returns `204` with the allowed
  methods, headers and a 10-minute max age. Preflight from a disallowed origin
  returns `403` with no CORS grant.
- Core WordPress CORS headers are removed before this policy is applied.
- Allowed request headers are `Authorization`, `Content-Type`, `X-WP-Nonce`,
  `X-Agency-Client` plus safe requested header names, filterable with
  `agency_headless_cors_headers`.
- `X-Agency-Cache-Tags`, `X-WP-Total` and `X-WP-TotalPages` are exposed to the
  browser.

CORS is not authentication. It only controls which browser origins may read a
response. Direct server-to-server requests are unaffected.

## REST routes

Both routes are read-only and public for published content. Menus are public
site structure; blocks require a public post or `edit_post` capability.

### `GET /wp-json/agency/v1/menus`

Returns classic menu locations or block-theme navigation posts.

Classic response:

```json
{
  "source": "classic",
  "menus": [
    {
      "location": "primary",
      "id": 12,
      "name": "Primary",
      "slug": "primary",
      "items": [
        {
          "id": 34,
          "title": "Home",
          "url": "https://example.test/",
          "parent": 0,
          "order": 1,
          "target": "",
          "description": "",
          "classes": [],
          "type": "post_type",
          "object_id": 2
        }
      ]
    }
  ]
}
```

Block-theme response uses `"source": "wp_navigation"` and each menu contains
`id`, `title`, `slug`, `modified`, raw `content` block markup and rendered
`html`. Falls back to classic locations when no published `wp_navigation` posts
exist.

### `GET /wp-json/agency/v1/blocks?post_id=123`

Returns the allowed block names for the post and the parsed blocks that are in
that allowlist.

```json
{
  "post_id": 123,
  "post_type": "post",
  "slug": "hello",
  "allowed_blocks": ["core/paragraph", "core/heading"],
  "blocks": [
    { "name": "core/paragraph", "attributes": { "content": "Hello" } }
  ]
}
```

Nested inner blocks are flattened. Post attributes are passed through as stored.
The allowed list comes from `get_allowed_block_types()` when available, then the
registered block registry. Filter it with `agency_headless_allowed_blocks`.

## Preview contract

When `preview_url` is set and `enable_preview` is true, WordPress
`preview_post_link` values are replaced with:

```text
{preview_url}?id=123&slug=hello&type=post&preview=true
```

The front end should treat `preview=true` as an authenticated editor preview and
verify the current WordPress user separately (for example with an Application
Password or a server-side session). This block deliberately does **not** put a
secret in the URL. If you need signed previews, issue a short-lived token in the
front end and validate it server-side; never reuse the revalidation secret.

Filter `agency_headless_preview_link` to change the final URL.

## Revalidation contract

On `save_post` and on a publish transition, published, viewable posts trigger a
single non-blocking request to `revalidate_url`.

Body:

```json
{
  "tags": ["post-123", "type-post", "slug-hello", "site"],
  "paths": ["/hello/"],
  "id": 123,
  "slug": "hello",
  "type": "post"
}
```

Headers:

```text
Content-Type: application/json
X-Agency-Timestamp: 1767225600
X-Agency-Signature: sha256=<hex>
```

The signature is `HMAC-SHA256(secret, timestamp + "." + rawBody)`. Verify it with
the raw body, not a re-serialised object. Example (Node/Next.js):

```js
import crypto from "node:crypto";

export function verifyAgencySignature(rawBody, timestamp, signature, secret) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  const received = String(signature || "").replace(/^sha256=/, "");
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return fresh && a.length === b.length && crypto.timingSafeEqual(a, b);
}
```

- `blocking` is false and the timeout is 2 seconds, so a slow front end cannot
  block WordPress saves.
- Autosaves, revisions and drafts are skipped.
- If `revalidate_secret` is empty, revalidation is skipped and an
  `agency_log` entry is written. It never sends unsigned payloads.
- `cache_tags` must be on for tags to be included. Paths always come from the
  post permalink and `agency_headless_revalidate_paths`.

## Cache tags

When `cache_tags` is true, singular front-end responses include:

```text
X-Agency-Cache-Tags: post-123, type-post, slug-hello, site
```

The same tag set is sent to `revalidate_url`. Suggested tag-based invalidation:

- `post-{id}`: the post page, feeds and any related cards.
- `type-{type}`: archives and listings for that post type.
- `slug-{slug}`: slug-keyed caches or redirects.
- `site`: global navigation, sitemap and shared layout caches.

Filter `agency_headless_cache_tags` to add or remove tags.

## Disabling the WordPress front end

When `disable_frontend` is true:

- REST, admin, AJAX, cron and WP-CLI requests are untouched.
- Logged-in users with `edit_posts` can still browse WordPress for editing.
- Every other front-end request is redirected with `302` to `preview_url` when
  it is set.
- If `preview_url` is empty, the request is turned into a `404` (no page content
  is served).

This includes feeds, sitemaps and search pages. If you need public sitemaps or
feeds for SEO, keep `disable_frontend` off or terminate them at the edge before
WordPress.

## Next.js / Expo integration contract

1. Fetch menus from `/wp-json/agency/v1/menus` and cache by the `site` tag.
2. Render blocks from `/wp-json/agency/v1/blocks?post_id=` or use the standard
   `/wp/v2/` endpoints for raw content. Treat block attributes as untrusted
   input; render only allowlisted block names.
3. Send browser requests with an exact `Origin` from `allowed_origins`. Do not
   send credentials unless `allow_credentials` is on for that origin.
4. Use Application Passwords for server-to-server writes and keep them on the
   server. Never ship WordPress cookies or Application Passwords to Expo.
5. For previews, open `preview_url` with `preview=true` and authenticate the
   editor in the front-end app's own session.
6. Implement `/api/revalidate` in the front end, verify the HMAC timestamp and
   body, then call `revalidateTag()` / `revalidatePath()` with the supplied tags
   and paths.

Suggested Next.js revalidation handler:

```js
import { revalidatePath, revalidateTag } from "next/cache";

export async function POST(request) {
  const rawBody = await request.text();
  const timestamp = request.headers.get("x-agency-timestamp");
  const signature = request.headers.get("x-agency-signature");

  if (!verifyAgencySignature(rawBody, timestamp, signature, process.env.AGENCY_HEADLESS_REVALIDATE_SECRET)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(rawBody);
  for (const tag of payload.tags || []) revalidateTag(tag);
  for (const path of payload.paths || []) revalidatePath(path);

  return Response.json({ ok: true });
}
```

## Store API notes

WooCommerce Store API (`/wp-json/wc/store/v1/*`) is separate from this block.
If a headless storefront calls it cross-origin:

- add the storefront origin to `allowed_origins`;
- keep `allow_credentials` false for guest carts unless you have reviewed the
  cart-token and nonce flow;
- never expose `/wc/v3` consumer key/secret pairs to a browser or Expo bundle;
- use the Store API's cart tokens and nonces for cart mutations, and Application
  Passwords only on the server;
- treat product, price and stock data as cacheable only with explicit tags and a
  short TTL. Do not add WooCommerce customer or order data to this block's tags.

## Auth boundaries

- Public reads: published posts, menus and blocks. No auth required.
- Private reads and all writes: WordPress authentication plus capabilities.
- Application Passwords: server-to-server only, HTTPS only, dedicated user.
- Browser sessions: use nonce-protected REST calls through the same origin or a
  carefully configured credentialed CORS origin.
- Revalidation: HMAC shared secret between WordPress and the front end. Rotate it
  like any other credential.

## Hooks

| Hook | Type | Purpose |
| --- | --- | --- |
| `agency_headless_allowed_origins` | filter | Replace the normalised origin allowlist. |
| `agency_headless_cors_headers` | filter | Adjust `Access-Control-Allow-Headers`. |
| `agency_headless_allowed_blocks` | filter | Adjust block names allowed in `/blocks`. |
| `agency_headless_preview_link` | filter | Replace the generated preview URL. |
| `agency_headless_cache_tags` | filter | Add or remove cache tags for a post. |
| `agency_headless_revalidate_paths` | filter | Add or remove revalidation paths. |
| `agency_headless_frontend_redirect` | filter | Change the disabled-front-end redirect target. |

## Operational notes

- Set `AGENCY_HEADLESS_REVALIDATE_SECRET` in the site environment, not in the
  repository.
- Keep the revalidation endpoint public but signature-verified; reject stale
  timestamps (5 minutes is a reasonable window).
- Log revalidation deliveries at the front end and correlate them with
  `X-Agency-Timestamp`.
- Test CORS with a real browser. `curl` does not enforce CORS.
- After changing `allowed_origins`, purge edge/CDN caches so preflight responses
  are not stale.

Password-protected posts require a satisfied WordPress post-password cookie or `edit_post` capability for that post. Published status alone is not sufficient. Test this separately from origin/CORS handling.
