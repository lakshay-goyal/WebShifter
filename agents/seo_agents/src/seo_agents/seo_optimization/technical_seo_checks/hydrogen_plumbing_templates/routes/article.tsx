import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";

import { PageContainer } from "~/components/ui";
import { canonicalHref, jsonLdHtml } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/article";

// `author` (not authorV2) is the Article field in this Storefront API version.
const ARTICLE_QUERY = gql(`query Article($blogHandle: String!, $articleHandle: String!) {
  blog(handle: $blogHandle) {
    articleByHandle(handle: $articleHandle) {
      title contentHtml publishedAt
      image { url altText }
      seo { title description }
      author { name }
    }
  }
}`);

export function meta({ loaderData, location, matches }: Route.MetaArgs) {
  const origin = (matches[0]?.loaderData as { canonicalOrigin?: string } | undefined)?.canonicalOrigin;
  const article = loaderData?.article;
  return [
    { title: article?.seo?.title || formatPageTitle(article?.title ?? "Article", getShopNameFromRootMatch(matches[0])) },
    { name: "description", content: article?.seo?.description ?? "" },
    ...(origin ? [{ tagName: "link", rel: "canonical", href: canonicalHref(origin, location.pathname) }] : []),
  ];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const data = readGraphqlData(
    await context.get(storefrontClientContext).graphql(ARTICLE_QUERY, {
      variables: { blogHandle: params.blogHandle, articleHandle: params.articleHandle },
    }),
  );
  const article = data?.blog?.articleByHandle;
  if (!article) throw new Response("Not Found", { status: 404 });
  return { article, url: new URL(request.url).origin + new URL(request.url).pathname };
}

export default function ArticleRoute({ loaderData }: Route.ComponentProps) {
  const { article, url } = loaderData;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    datePublished: article.publishedAt,
    image: article.image?.url ? [article.image.url] : undefined,
    author: article.author?.name ? { "@type": "Person", name: article.author.name } : undefined,
    mainEntityOfPage: url,
  };
  return (
    <main id="main-content" className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <PageContainer className="py-12">
        <h1 className="type-display">{article.title}</h1>
        <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: article.contentHtml }} />
      </PageContainer>
    </main>
  );
}
