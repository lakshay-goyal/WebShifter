import { readGraphqlData } from "@agency/commerce-core";
import {
  gql,
  type StorefrontApi,
  type StorefrontClient,
} from "@shopify/hydrogen";

import {
  normalizeStorefrontShop,
  type StorefrontShop,
} from "~/lib/storefront-shop";

export const ROOT_LAYOUT_QUERY = gql(`
  query RootLayout($country: CountryCode, $language: LanguageCode, $mainMenu: String!, $footerMenu: String!)
  @inContext(country: $country, language: $language) {
    mainMenu: menu(handle:$mainMenu) { items { title url } }
    footerMenu: menu(handle:$footerMenu) { items { title url } }
    shop {
      id
      name
      brand {
        logo {
          alt
          image {
            url
            altText
            width
            height
          }
        }
      }
      paymentSettings {
        acceptedCardBrands
        supportedDigitalWallets
      }
    }
    localization {
      country {
        currency {
          isoCode
        }
      }
    }
  }
`);

export type RootLayoutQueryResult = StorefrontApi.ResultOf<
  typeof ROOT_LAYOUT_QUERY
>;

type RootLayoutLoaderData = {
  shopId: string;
  shopInfo: StorefrontShop;
  // Browse events carry no price, so shopify.js reads their currency from
  // window.Shopify.currency.active. The cart tracker only sets that once a cart exists,
  // so the bootstrap needs it up front.
  currency: string;
  navigation: { title: string; url: string }[];
  footerNavigation: { title: string; url: string }[];
};

export async function loadRootLayout(
  storefrontClient: Pick<StorefrontClient, "graphql">,
  menus = { mainMenu: "main-menu", footerMenu: "footer" },
): Promise<RootLayoutLoaderData> {
  const layoutResult = await storefrontClient.graphql(ROOT_LAYOUT_QUERY, {
    variables: menus,
  });

  const data = readGraphqlData(layoutResult);

  const { shop, localization } = data;
  return {
    navigation: normalizeMenu(data.mainMenu?.items ?? []),
    footerNavigation: normalizeMenu(data.footerMenu?.items ?? []),
    shopId: shop.id,
    shopInfo: normalizeStorefrontShop(shop),
    currency: localization.country.currency.isoCode,
  };
}

function normalizeMenu(
  items: readonly { title: string; url?: string | null }[],
) {
  return items.flatMap((item) => {
    if (!item.url) return [];
    try {
      const url = new URL(item.url);
      if (url.protocol !== "https:") return [];
      return [
        {
          title: item.title,
          url: url.hostname.endsWith(".myshopify.com")
            ? url.pathname + url.search + url.hash
            : url.href,
        },
      ];
    } catch {
      return [];
    }
  });
}
