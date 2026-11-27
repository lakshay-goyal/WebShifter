import { Cache, type CachingStrategy } from "@shopify/hydrogen";

/**
 * Response caching for full pages.
 *
 * Anonymous catalogue pages use Hydrogen's short strategy (fresh for a second,
 * then served stale while revalidating), so a CDN absorbs traffic spikes and a
 * published settings change still appears within seconds. Anything that can
 * carry a person's data stays `no-store`: account, cart, checkout handoffs,
 * API routes, mutations, responses that set a cookie, requests that carry the
 * cart or customer session cookie, requests with a `cartId` query parameter
 * (Hydrogen's `getCartId` reads it BEFORE the cookie, so
 * `/products/x?cartId=gid://shopify/Cart/...` renders that cart with no
 * cookies at all), and any page whose root loader actually rendered a cart.
 *
 * Vary: public HTML is sent with `Vary: Cookie`. The cart and session live in
 * cookies, so a browser that cached the anonymous page must not reuse it once
 * the shopper has a cart cookie. We chose `Vary: Cookie` over
 * `private` + `CDN-Cache-Control`/`s-maxage` because Oxygen does not document
 * honouring `CDN-Cache-Control`: `private` could silently switch off edge
 * caching, while `Vary` is the standard signal every browser and Vary-aware
 * cache respects. A cache that ignores `Vary` can only ever serve the anonymous
 * page (personal requests and responses are `no-store` at origin), and the
 * cart drawer still loads the live cart for a shopper who already has one.
 */
export const NO_STORE = "no-store";

/** Paths whose HTML is the same for every anonymous visitor. */
const PUBLIC_PATHS = [
  /^\/$/,
  /^\/products\/[^/]+\/?$/,
  /^\/collections\/?$/,
  /^\/collections\/[^/]+\/?$/,
  /^\/search\/?$/,
  /^\/pages\/[^/]+\/?$/,
  /^\/policies\/[^/]+\/?$/,
];

/** Cookies that personalise the server-rendered page. */
const PERSONAL_COOKIES = /(?:^|;\s*)(cart|__Host-session|customer[^=]*)=/;

export function cacheControlHeader(strategy: CachingStrategy): string {
  if (strategy.mode === "no-store") return NO_STORE;
  const parts: string[] = [strategy.mode ?? "public"];
  if (strategy.maxAge !== undefined) parts.push(`max-age=${strategy.maxAge}`);
  if (strategy.staleWhileRevalidate)
    parts.push(`stale-while-revalidate=${strategy.staleWhileRevalidate}`);
  if (strategy.staleIfError) parts.push(`stale-if-error=${strategy.staleIfError}`);
  return parts.join(", ");
}

export type PageCacheOptions = {
  /** The root loader rendered a cart (from a cookie or a `cartId` parameter). */
  cartRendered?: boolean;
};

export function pageCacheControl(
  request: Request,
  response: Response,
  { cartRendered = false }: PageCacheOptions = {},
): string {
  const existing = response.headers.get("Cache-Control");
  // A route that already chose private/no-store keeps its stricter answer.
  if (existing && /no-store|private/.test(existing)) return existing;
  if (request.method !== "GET" && request.method !== "HEAD") return NO_STORE;
  if (response.status !== 200) return NO_STORE;
  if (response.headers.has("Set-Cookie")) return NO_STORE;
  if (request.headers.has("Authorization")) return NO_STORE;
  if (PERSONAL_COOKIES.test(request.headers.get("Cookie") ?? "")) return NO_STORE;
  if (cartRendered) return NO_STORE;
  const { pathname, searchParams } = new URL(request.url);
  if (searchParams.has("cartId")) return NO_STORE;
  if (!PUBLIC_PATHS.some((pattern) => pattern.test(pathname))) return NO_STORE;
  return cacheControlHeader(Cache.short());
}

/** Sets Cache-Control, plus `Vary: Cookie` on publicly cacheable HTML (see above). */
export function applyPageCacheHeaders(
  request: Request,
  response: Response,
  options: PageCacheOptions = {},
): void {
  const value = pageCacheControl(request, response, options);
  response.headers.set("Cache-Control", value);
  if (!/^public\b/.test(value)) return;
  const vary = response.headers.get("Vary");
  if (!vary) response.headers.set("Vary", "Cookie");
  else if (!/(?:^|,)\s*(?:cookie|\*)\s*(?:,|$)/i.test(vary)) response.headers.set("Vary", `${vary}, Cookie`);
}
