import { readGraphqlData, parseStoreSettings } from "@agency/commerce-core";
import { gql } from "@shopify/hydrogen";
import { useRouteLoaderData } from "react-router";

import {
  COLLECTION_CARD_FRAGMENT,
  type CollectionCardData,
} from "~/components/CollectionCard";
import {
  PRODUCT_CARD_FRAGMENT,
  type ProductCardData,
} from "~/components/ProductCard";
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
    query Home($country: CountryCode, $language: LanguageCode) @inContext(country:$country, language:$language) {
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
  const data = readGraphqlData(await storefrontClient.graphql(HOME_QUERY));

  const featuredProducts: ProductCardData[] = data?.products.nodes ?? [];
  const featuredCollections: CollectionCardData[] =
    data?.collections.nodes ?? [];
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

  const settings = rootData?.settings ?? parseStoreSettings({});
  const sections = {
    hero: (
      <HeroSection
        key="hero"
        title={settings.hero_title || hero.heading}
        description={settings.hero_description || hero.description || undefined}
        image={
          settings.hero_image
            ? { url: settings.hero_image, altText: settings.hero_image_alt }
            : hero.image
        }
        actions={[
          {
            label: settings.hero_button,
            to: settings.hero_link,
            variant: "primary",
          },
        ]}
        variant={
          settings.hero_image || hero.image
            ? (settings.hero_variant as "overlay" | "split" | "minimal")
            : "minimal"
        }
        align="start"
      />
    ),
    products: (
      <ProductGridSection
        key="products"
        id="new-arrivals"
        heading={settings.products_heading}
        products={loaderData.featuredProducts}
      />
    ),
    collections: (
      <CollectionGridSection
        key="collections"
        id="shop-by-category"
        heading={settings.collections_heading}
        collections={loaderData.featuredCollections}
        columns={Number(settings.collection_columns) as 2 | 3 | 4}
      />
    ),
  };
  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      {settings.sections
        .split(",")
        .map((section) => sections[section as keyof typeof sections])}
    </main>
  );
}
