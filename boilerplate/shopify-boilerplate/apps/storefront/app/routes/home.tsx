import { gql } from "@shopify/hydrogen";
import { useRouteLoaderData } from "react-router";

import {
  COLLECTION_CARD_FRAGMENT,
  type CollectionCardData,
} from "~/components/CollectionCard";
import { PRODUCT_CARD_FRAGMENT, type ProductCardData } from "~/components/ProductCard";
import { CollectionGridSection } from "~/components/sections/collection-grid-section";
import { HeroSection } from "~/components/sections/hero-section";
import { ProductGridSection } from "~/components/sections/product-grid-section";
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

export default function Home({ loaderData }: Route.ComponentProps) {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const hero = selectHomeHero(
    loaderData.heroCollections,
    rootData?.shopInfo.name ?? FALLBACK_SHOP_NAME,
  );

  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <HeroSection
        title={hero.heading}
        description={hero.description ?? undefined}
        image={hero.image}
        actions={[{ label: "Shop now", to: hero.to, variant: "primary" }]}
        variant={hero.image ? "overlay" : "minimal"}
        align="start"
        className={hero.image ? "min-h-hero" : "py-16 md:py-20"}
      />
      <ProductGridSection
        id="new-arrivals"
        heading="New arrivals"
        products={loaderData.featuredProducts}
        action={{ label: "Collections", to: "/collections" }}
      />
      <CollectionGridSection
        id="shop-by-category"
        heading="Shop by category"
        collections={loaderData.featuredCollections}
        columns={3}
      />
    </main>
  );
}
