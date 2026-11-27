import { Cache, type CachingStrategy } from "@shopify/hydrogen";

/**
 * Response caching for full pages.
 *
 * Anonymous catalogue pages use Hydrogen's short strategy (fresh for a second,
 * then served stale while revalidating), so a CDN absorbs traffic spikes and a
 * published settings change still appears within seconds. Anything that can
 * carry a person's data stays `no-store`: account, cart, checkout handoffs,
 * API routes, mutations, responses that set a cookie, and requests that carry
 * the cart or customer session cookie (the root loader renders the cart).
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

export function pageCacheControl(request: Request, response: Response): string {
  const existing = response.headers.get("Cache-Control");
  // A route that already chose private/no-store keeps its stricter answer.
  if (existing && /no-store|private/.test(existing)) return existing;
  if (request.method !== "GET" && request.method !== "HEAD") return NO_STORE;
  if (response.status !== 200) return NO_STORE;
  if (response.headers.has("Set-Cookie")) return NO_STORE;
  if (request.headers.has("Authorization")) return NO_STORE;
  if (PERSONAL_COOKIES.test(request.headers.get("Cookie") ?? "")) return NO_STORE;
  const { pathname } = new URL(request.url);
  if (!PUBLIC_PATHS.some((pattern) => pattern.test(pathname))) return NO_STORE;
  return cacheControlHeader(Cache.short());
}
