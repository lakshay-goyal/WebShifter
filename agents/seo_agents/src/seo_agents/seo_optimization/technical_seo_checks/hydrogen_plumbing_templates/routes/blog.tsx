import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";
import { Link } from "react-router";

import { PageContainer } from "~/components/ui";
import { canonicalHref } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/blog";

const BLOG_QUERY = gql(`query Blog($handle: String!) {
  blog(handle: $handle) {
    title
    seo { title description }
    articles(first: 12) { nodes { handle title excerpt publishedAt } }
  }
}`);

export function meta({ loaderData, location, matches }: Route.MetaArgs) {
  const origin = (matches[0]?.loaderData as { canonicalOrigin?: string } | undefined)?.canonicalOrigin;
  const blog = loaderData?.blog;
  return [
    { title: blog?.seo?.title || formatPageTitle(blog?.title ?? "Blog", getShopNameFromRootMatch(matches[0])) },
    { name: "description", content: blog?.seo?.description ?? "" },
    ...(origin ? [{ tagName: "link", rel: "canonical", href: canonicalHref(origin, location.pathname) }] : []),
  ];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const data = readGraphqlData(
    await context.get(storefrontClientContext).graphql(BLOG_QUERY, { variables: { handle: params.blogHandle } }),
  );
  if (!data?.blog) throw new Response("Not Found", { status: 404 });
  return { blog: data.blog, blogHandle: params.blogHandle };
}

export default function BlogRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main id="main-content" className="flex-1">
      <PageContainer className="py-12">
        <h1 className="type-display">{loaderData.blog.title}</h1>
        <ul className="mt-8 grid gap-6">
          {loaderData.blog.articles.nodes.map((article) => (
            <li key={article.handle}>
              <Link to={`/blogs/${loaderData.blogHandle}/${article.handle}`} className="type-heading-md">
                {article.title}
              </Link>
              {article.excerpt ? <p className="mt-2">{article.excerpt}</p> : null}
            </li>
          ))}
        </ul>
      </PageContainer>
    </main>
  );
}
