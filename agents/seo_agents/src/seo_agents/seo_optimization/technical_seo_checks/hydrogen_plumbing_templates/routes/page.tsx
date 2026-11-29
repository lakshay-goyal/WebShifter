import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";

import { PageContainer } from "~/components/ui";
import { canonicalHref } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/page";

const PAGE_QUERY = gql(`query Page($handle: String!) {
  page(handle: $handle) { title body seo { title description } }
}`);

export function meta({ loaderData, location, matches }: Route.MetaArgs) {
  const origin = (matches[0]?.loaderData as { canonicalOrigin?: string } | undefined)?.canonicalOrigin;
  const page = loaderData?.page;
  return [
    { title: page?.seo?.title || formatPageTitle(page?.title ?? "Page", getShopNameFromRootMatch(matches[0])) },
    { name: "description", content: page?.seo?.description ?? "" },
    ...(origin ? [{ tagName: "link", rel: "canonical", href: canonicalHref(origin, location.pathname) }] : []),
  ];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const data = readGraphqlData(
    await context.get(storefrontClientContext).graphql(PAGE_QUERY, { variables: { handle: params.handle } }),
  );
  if (!data?.page) throw new Response("Not Found", { status: 404 });
  return { page: data.page };
}

export default function PageRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main id="main-content" className="flex-1">
      <PageContainer className="py-12">
        <h1 className="type-display">{loaderData.page.title}</h1>
        <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: loaderData.page.body }} />
      </PageContainer>
    </main>
  );
}
