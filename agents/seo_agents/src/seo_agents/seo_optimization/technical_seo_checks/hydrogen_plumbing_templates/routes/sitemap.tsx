import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";

import { SITEMAP_TYPES, type SitemapKey, xmlEscape } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/sitemap";

const SITEMAP_QUERY = gql(`query Sitemap($type: SitemapType!, $page: Int!) {
  sitemap(type: $type) {
    resources(page: $page) {
      hasNextPage
      items { handle updatedAt ... on SitemapResource { title image { filepath alt } } }
    }
  }
}`);

const PATHS: Record<SitemapKey, (handle: string) => string> = {
  products: (h) => `/products/${h}`,
  collections: (h) => `/collections/${h}`,
  pages: (h) => `/pages/${h}`,
  blogs: (h) => `/blogs/${h}`,
  // Shopify returns ARTICLE handles as `<blogHandle>/<articleHandle>`.
  articles: (h) => `/blogs/${h}`,
};

type SitemapItem = { handle: string; updatedAt?: string | null; image?: { filepath?: string | null } | null };

function urlset(origin: string, items: { loc: string; lastmod?: string | null; image?: string | null }[]) {
  const body = items
    .map((item) =>
      `<url><loc>${xmlEscape(origin + item.loc)}</loc>` +
      (item.lastmod ? `<lastmod>${xmlEscape(item.lastmod)}</lastmod>` : "") +
      (item.image ? `<image:image><image:loc>${xmlEscape(item.image)}</image:loc></image:image>` : "") +
      "</url>",
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${body}</urlset>`;
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const origin = new URL(request.url).origin;
  const page = Number(params.page);
  if (!Number.isInteger(page) || page < 1) throw new Response("Not Found", { status: 404 });
  let items: { loc: string; lastmod?: string | null; image?: string | null }[];
  if (params.type === "static") {
    if (page !== 1) throw new Response("Not Found", { status: 404 });
    items = [{ loc: "/" }, { loc: "/collections" }];
  } else {
    const key = params.type as SitemapKey;
    if (!(key in SITEMAP_TYPES)) throw new Response("Not Found", { status: 404 });
    const data = readGraphqlData(
      await context.get(storefrontClientContext).graphql(SITEMAP_QUERY, {
        variables: { type: SITEMAP_TYPES[key], page },
      }),
    );
    const found = (data?.sitemap?.resources?.items ?? []) as SitemapItem[];
    if (found.length === 0) throw new Response("Not Found", { status: 404 });
    items = found.map((item) => ({
      loc: PATHS[key](item.handle),
      lastmod: item.updatedAt,
      image: item.image?.filepath ?? null,
    }));
  }
  return new Response(urlset(origin, items), {
    headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
  });
}
