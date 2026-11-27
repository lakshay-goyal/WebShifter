/**
 * Responsive sizing for Shopify CDN image URLs (cdn.shopify.com, mock.shop and
 * subdomains). Third-party URLs pass through unchanged and get no srcset, so a
 * foreign host is never asked for parameters it does not understand.
 */
const SHOPIFY_CDN_HOSTS = ["cdn.shopify.com", "mock.shop"];

/** Default candidate widths: phones through 2× desktop columns. */
export const RESPONSIVE_WIDTHS = [320, 480, 640, 800, 1080, 1440, 1920] as const;

function isShopifyImageHost(hostname: string): boolean {
  return SHOPIFY_CDN_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

export function shopifyImageUrl(url: string, width?: number): string {
  if (!width) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!isShopifyImageHost(parsed.hostname)) return url;
  parsed.searchParams.set("width", String(width));
  return parsed.toString();
}

/**
 * `srcset` with width descriptors, capped at the intrinsic width when known so
 * the CDN is never asked to upscale. Returns undefined for non-Shopify hosts.
 */
export function responsiveSrcSet(
  url: string,
  options: { widths?: readonly number[]; intrinsicWidth?: number | null } = {},
): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (!isShopifyImageHost(parsed.hostname)) return undefined;
  const max = options.intrinsicWidth ?? Number.POSITIVE_INFINITY;
  const widths = [...new Set((options.widths ?? RESPONSIVE_WIDTHS).filter((width) => width <= max))];
  if (options.intrinsicWidth && !widths.includes(options.intrinsicWidth) && options.intrinsicWidth < 1920) {
    widths.push(options.intrinsicWidth);
  }
  if (!widths.length) return undefined;
  return widths
    .sort((a, b) => a - b)
    .map((width) => `${shopifyImageUrl(url, width)} ${width}w`)
    .join(", ");
}
