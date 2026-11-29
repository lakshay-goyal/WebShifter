/**
 * SEO helpers (added by seo-fix). Hydrogen 2026.10 exports no getSeoMeta / sitemap helpers, so these stay local.
 */
export const SITEMAP_TYPES = {
  products: "PRODUCT",
  collections: "COLLECTION",
  pages: "PAGE",
  blogs: "BLOG",
  articles: "ARTICLE",
} as const;
export type SitemapKey = keyof typeof SITEMAP_TYPES;

/** Canonical = primary domain + path, no query (variants, filters, sort, cursors, UTM all dropped). */
export function canonicalHref(origin: string, pathname: string): string {
  return new URL(pathname.replace(/\/+$/, "") || "/", origin).href;
}

/** JSON-LD for dangerouslySetInnerHTML: `<` is escaped so merchant text cannot close the script tag. */
export function jsonLdHtml(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}

export const NOINDEX_FOLLOW = { name: "robots", content: "noindex, follow" } as const;

const FACET_PARAM = (key: string) => key.startsWith("filter.") || key === "sort_by" || key === "reverse";

/**
 * Collection indexing policy (D5): filtered or sorted URLs canonicalize to the plain collection and are
 * noindex, follow; cursor pages (?after=) are self-canonical and noindex, follow; the plain collection is indexable.
 */
export function collectionIndexing(origin: string, pathname: string, search: string) {
  const params = new URLSearchParams(search);
  const faceted = [...params.keys()].some(FACET_PARAM);
  const after = params.get("after");
  if (faceted) return { canonical: canonicalHref(origin, pathname), robots: "noindex, follow" };
  if (after) {
    return {
      canonical: `${canonicalHref(origin, pathname)}?after=${encodeURIComponent(after)}`,
      robots: "noindex, follow",
    };
  }
  return { canonical: canonicalHref(origin, pathname), robots: null };
}

export function xmlEscape(value: string): string {
  return value.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c] ?? c);
}
