import {
  storefrontClient,
  PRODUCTS_QUERY,
  CART_CREATE_MUTATION,
} from '../packages/commerce/src/index';

const domain = process.env.SHOPIFY_STORE;
const publicToken = process.env.SHOPIFY_STOREFRONT_PUBLIC_TOKEN;
if (!domain || !publicToken) {
  throw new Error('Set SHOPIFY_STORE and SHOPIFY_STOREFRONT_PUBLIC_TOKEN');
}

const query = storefrontClient({
  domain,
  publicToken,
  apiVersion: process.env.SHOPIFY_API_VERSION || '2026-10',
});

const products = await query<{
  products: {
    nodes: Array<{
      title: string;
      variants: {nodes: Array<{id: string; availableForSale: boolean}>};
    }>;
  };
}>(PRODUCTS_QUERY, {first: 10});

const variant = products.products.nodes
  .flatMap((p) => p.variants.nodes)
  .find((v) => v.availableForSale);
if (!variant) {
  throw new Error('Publish an available variant to this storefront channel');
}

const result = await query<{
  cartCreate: {
    cart: {checkoutUrl: string; totalQuantity: number} | null;
    userErrors: Array<{message: string}>;
  };
}>(CART_CREATE_MUTATION, {
  input: {lines: [{merchandiseId: variant.id, quantity: 1}]},
});

if (result.cartCreate.userErrors.length || !result.cartCreate.cart) {
  throw new Error(JSON.stringify(result.cartCreate.userErrors));
}
if (result.cartCreate.cart.totalQuantity !== 1) {
  throw new Error('Unexpected cart quantity');
}
console.log(
  'Catalog and cart passed; checkout URL returned:',
  Boolean(result.cartCreate.cart.checkoutUrl),
);
