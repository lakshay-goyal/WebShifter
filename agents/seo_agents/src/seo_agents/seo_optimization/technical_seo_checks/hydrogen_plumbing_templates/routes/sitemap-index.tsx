import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";

import { SITEMAP_TYPES } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/sitemap-index";

const SITEMAP_INDEX_QUERY = gql(`query SitemapIndex {
  products: sitemap(type: PRODUCT) { pagesCount { count } }
  collections: sitemap(type: COLLECTION) { pagesCount { count } }
  pages: sitemap(type: PAGE) { pagesCount { count } }
  blogs: sitemap(type: BLOG) { pagesCount { count } }
  articles: sitemap(type: ARTICLE) { pagesCount { count } }
}`);

export async function loader({ context, request }: Route.LoaderArgs) {
  const origin = new URL(request.url).origin;
  const data = readGraphqlData(await context.get(storefrontClientContext).graphql(SITEMAP_INDEX_QUERY));
  const entries = [`<sitemap><loc>${origin}/sitemap/static/1</loc></sitemap>`].concat(
    (Object.keys(SITEMAP_TYPES) as (keyof typeof SITEMAP_TYPES)[]).flatMap((key) =>
      Array.from(
        { length: data?.[key]?.pagesCount?.count ?? 0 },
        (_, i) => `<sitemap><loc>${origin}/sitemap/${key}/${i + 1}</loc></sitemap>`,
      ),
    ),
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</sitemapindex>`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
  });
}
