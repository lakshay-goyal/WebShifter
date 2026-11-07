import { ArrowRight, Grid, Section } from "@agency/components";
import { gql } from "@shopify/hydrogen";
import { useRouteLoaderData } from "react-router";

import {
  CollectionCard,
  COLLECTION_CARD_FRAGMENT,
  type CollectionCardData,
} from "~/components/CollectionCard";
import { HomeHero } from "~/components/HomeHero";
import { ProductCard, PRODUCT_CARD_FRAGMENT, type ProductCardData } from "~/components/ProductCard";
import { PageContainer, TextLink } from "~/components/ui";
import { selectHomeHero } from "~/lib/home-hero";
import { storefrontClientContext } from "~/lib/storefront";
import {
  FALLBACK_SHOP_NAME,
  formatPageTitle,
  getShopNameFromRootMatch,
} from "~/lib/storefront-shop";
import type { loader as rootLoader } from "~/root";

import type { Route } from "./+types/home";

const HOME_QUERY = gql(
  `
    query Home {
      products(first: 8, sortKey: CREATED_AT, reverse: true) {
        nodes {
          ...ProductCard
        }
      }
      collections(first: 3) {
        nodes {
          ...CollectionCard
        }
      }
      heroCollections: collections(first: 1, sortKey: UPDATED_AT, reverse: true) {
        nodes {
          title
          handle
          description
          image {
            url
            altText
          }
          products(first: 1) {
            nodes {
              featuredImage {
                url
                altText
              }
            }
          }
        }
      }
    }
  `,
  [PRODUCT_CARD_FRAGMENT, COLLECTION_CARD_FRAGMENT],
);

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Home", shopName) },
    {
      name: "description",
      content: `Shop new arrivals and featured categories at ${shopName}.`,
    },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const storefrontClient = context.get(storefrontClientContext);
  const { data } = await storefrontClient.graphql(HOME_QUERY);

  const featuredProducts: ProductCardData[] = data?.products.nodes ?? [];
  const featuredCollections: CollectionCardData[] = data?.collections.nodes ?? [];
  const heroCollections = data?.heroCollections.nodes ?? [];

  return {
    featuredProducts,
    featuredCollections,
    heroCollections,
  };
}

function NewArrivals({ products }: { products: readonly ProductCardData[] }) {
  return (
    <Section
      tone="surface"
      spacing="none"
      container="none"
      className="w-full pt-20 pb-12"
      aria-labelledby="new-arrivals-heading"
    >
      <PageContainer className="mb-4 flex items-center justify-between gap-4">
        <h2 id="new-arrivals-heading" className="type-heading-xl">
          New arrivals
        </h2>
        <TextLink
          to="/collections"
          variant="navigation"
          className="min-h-touch-target text-on-surface inline-flex items-center gap-1 text-sm font-normal hover:no-underline"
          endIcon={<ArrowRight className="size-4" />}
        >
          Collections
        </TextLink>
      </PageContainer>

      {products.length > 0 ? (
        <PageContainer className="contain-paint">
          <Grid
            as="ul"
            role="list"
            columns={4}
            gap="0.25rem 2.5rem"
            className="m-0 list-none p-0"
          >
            {products.map((product) => (
              <li key={product.handle}>
                <ProductCard product={product} />
              </li>
            ))}
          </Grid>
        </PageContainer>
      ) : null}
    </Section>
  );
}

function ShopByCategory({ collections }: { collections: readonly CollectionCardData[] }) {
  return (
    <Section
      spacing="none"
      container="none"
      className="w-full py-12"
      aria-labelledby="category-heading"
    >
      <PageContainer>
        <h2 id="category-heading" className="type-heading-xl mb-4">
          Shop by category
        </h2>
        {collections.length > 0 ? (
          <Grid as="ul" role="list" columns={3} gap="none" className="m-0 list-none p-0">
            {collections.map((collection) => (
              <li key={collection.handle}>
                <CollectionCard collection={collection} />
              </li>
            ))}
          </Grid>
        ) : null}
      </PageContainer>
    </Section>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const hero = selectHomeHero(
    loaderData.heroCollections,
    rootData?.shopInfo.name ?? FALLBACK_SHOP_NAME,
  );

  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <HomeHero hero={hero} />
      <NewArrivals products={loaderData.featuredProducts} />
      <ShopByCategory collections={loaderData.featuredCollections} />
    </main>
  );
}
