export type StorefrontConfig = {
  domain: string;
  publicToken: string;
  apiVersion: string;
};

export function storefrontClient(config: StorefrontConfig) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(config.domain)) {
    throw new Error('Expected a myshopify.com hostname without a URL scheme');
  }
  if (!/^\d{4}-(01|04|07|10)$/.test(config.apiVersion)) {
    throw new Error('Expected a quarterly Shopify API version');
  }
  return async function query<T>(
    document: string,
    variables: Record<string, unknown> = {},
  ): Promise<T> {
    const response = await fetch(
      `https://${config.domain}/api/${config.apiVersion}/graphql.json`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Storefront-Access-Token': config.publicToken,
        },
        body: JSON.stringify({query: document, variables}),
      },
    );
    if (!response.ok) throw new Error(`Storefront HTTP ${response.status}`);
    const body = (await response.json()) as {data?: T; errors?: unknown[]};
    if (body.errors?.length || !body.data) {
      throw new Error('Storefront GraphQL request failed');
    }
    return body.data;
  };
}

export const PRODUCTS_QUERY = `#graphql
query Products($first: Int!, $country: CountryCode, $language: LanguageCode) @inContext(country:$country,language:$language) {
  products(first: $first) {
    nodes { id handle title selectedOrFirstAvailableVariant { id availableForSale } }
  }
}`;

export const CART_CREATE_MUTATION = `#graphql
mutation CartCreate($input: CartInput!) {
  cartCreate(input: $input) {
    cart { id checkoutUrl totalQuantity }
    userErrors { field message }
  }
}`;

/** Public published configuration; needs unauthenticated_read_metaobjects. */
export const STORE_SETTINGS_QUERY = `query StoreSettings { metaobject(handle:{type:"agency_storefront_settings",handle:"published"}) { fields { key value } } }`;
