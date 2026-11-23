import { Breadcrumbs, EmptyState, Grid } from "@agency/components";

import { CollectionCard } from "~/components/CollectionCard";
import { PageContainer } from "~/components/ui";
import { loadCollectionsPage } from "~/lib/collections";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/collections";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Collections", shopName) },
    {
      name: "description",
      content: `Browse all ${shopName} collections.`,
    },
  ];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const storefrontClient = context.get(storefrontClientContext);
  return loadCollectionsPage({ storefrontClient, request });
}

type CollectionNode = Route.ComponentProps["loaderData"]["collections"]["nodes"][number];

function BreadcrumbJsonLd({ origin }: { origin: string }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${origin}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Collections",
        item: `${origin}/collections`,
      },
    ],
  };

  return <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>;
}

function CollectionsGrid({ collections }: { collections: readonly CollectionNode[] }) {
  if (collections.length === 0) {
    return (
      <EmptyState
        variant="panel"
        title="No collections found"
        description="No collections available."
      />
    );
  }

  return (
    <>
      <h2 className="sr-only">Browse collections</h2>
      <Grid as="ul" role="list" columns={3} gap="md" className="m-0 list-none p-0">
        {collections.map((collection, index) => (
          <li key={collection.handle}>
            <CollectionCard collection={collection} priority={index === 0} />
          </li>
        ))}
      </Grid>
    </>
  );
}

export default function CollectionsRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <PageContainer className="py-8 md:py-12">
        <BreadcrumbJsonLd origin={loaderData.origin} />
        <Breadcrumbs
          className="mb-6"
          separator="slash"
          items={[{ label: "Home", href: "/" }, { label: "Collections", current: true }]}
        />
        <div className="mb-8">
          <h1 className="type-display text-on-surface">Collections</h1>
        </div>
        <CollectionsGrid collections={loaderData.collections.nodes} />
      </PageContainer>
    </main>
  );
}
