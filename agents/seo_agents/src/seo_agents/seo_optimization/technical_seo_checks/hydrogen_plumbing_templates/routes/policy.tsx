import { readGraphqlData } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";

import { PageContainer } from "~/components/ui";
import { canonicalHref } from "~/lib/seo";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/policy";

const POLICY_FIELDS = {
  "privacy-policy": "privacyPolicy",
  "refund-policy": "refundPolicy",
  "shipping-policy": "shippingPolicy",
  "terms-of-service": "termsOfService",
  "subscription-policy": "subscriptionPolicy",
} as const;

const POLICIES_QUERY = gql(`query Policies {
  shop {
    privacyPolicy { title body handle }
    refundPolicy { title body handle }
    shippingPolicy { title body handle }
    termsOfService { title body handle }
    subscriptionPolicy { title body handle }
  }
}`);

export function meta({ loaderData, location, matches }: Route.MetaArgs) {
  const origin = (matches[0]?.loaderData as { canonicalOrigin?: string } | undefined)?.canonicalOrigin;
  return [
    { title: formatPageTitle(loaderData?.policy?.title ?? "Policy", getShopNameFromRootMatch(matches[0])) },
    ...(origin ? [{ tagName: "link", rel: "canonical", href: canonicalHref(origin, location.pathname) }] : []),
  ];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const field = POLICY_FIELDS[params.handle as keyof typeof POLICY_FIELDS];
  if (!field) throw new Response("Not Found", { status: 404 });
  const data = readGraphqlData(await context.get(storefrontClientContext).graphql(POLICIES_QUERY));
  const policy = data?.shop?.[field];
  if (!policy) throw new Response("Not Found", { status: 404 });
  return { policy };
}

export default function PolicyRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main id="main-content" className="flex-1">
      <PageContainer className="py-12">
        <h1 className="type-display">{loaderData.policy.title}</h1>
        <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: loaderData.policy.body }} />
      </PageContainer>
    </main>
  );
}
