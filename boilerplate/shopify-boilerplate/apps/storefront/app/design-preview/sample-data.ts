import type { CartLike } from "@agency/commerce-core";

import type { CollectionCardData } from "~/components/CollectionCard";
import type { ProductCardData } from "~/components/ProductCard";

/**
 * SAMPLE data for the design preview only. Every title carries "Sample" so it
 * cannot be mistaken for client catalog content in screenshots or approvals.
 * Replace with real catalog imagery (context/data/products) before judging
 * final art-direction fidelity; sample media only proves layout.
 */
export const SAMPLE_LABEL = "Sample";

function sampleImage(label: string, width: number, height: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="rgb(226 222 214)"/>` +
    `<path d="M0 ${height} L${width} 0" stroke="rgb(196 190 180)" stroke-width="2"/>` +
    `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="system-ui" font-size="${Math.round(width / 14)}" fill="rgb(90 96 92)">SAMPLE · ${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function sampleProduct(index: number, price: string, compareAt: string, available = true): ProductCardData {
  const title = `${SAMPLE_LABEL} product ${index}`;
  return {
    handle: `sample-product-${index}`,
    title,
    featuredImage: { url: sampleImage(`product ${index}`, 800, 1000), altText: `${title} image`, width: 800, height: 1000 },
    images: { nodes: [{ url: sampleImage(`product ${index} alt`, 800, 1000), altText: `${title} alternate image`, width: 800, height: 1000 }] },
    availableForSale: available,
    priceRange: { minVariantPrice: { amount: price, currencyCode: "USD" } },
    compareAtPriceRange: { minVariantPrice: { amount: compareAt, currencyCode: "USD" } },
  };
}

export const SAMPLE_PRODUCTS: ProductCardData[] = [
  sampleProduct(1, "120.00", "0.00"),
  sampleProduct(2, "89.00", "110.00"),
  sampleProduct(3, "240.00", "0.00", false),
  sampleProduct(4, "56.00", "0.00"),
];

function sampleCollection(index: number): CollectionCardData {
  const title = `${SAMPLE_LABEL} collection ${index}`;
  return {
    handle: `sample-collection-${index}`,
    title,
    image: { url: sampleImage(`collection ${index}`, 1200, 900), altText: `${title} image`, width: 1200, height: 900 },
    products: { nodes: [] },
    productCountProbe: { nodes: [{ id: `sample-${index}-1` }, { id: `sample-${index}-2` }], pageInfo: { hasNextPage: false } },
  };
}

export const SAMPLE_COLLECTIONS: CollectionCardData[] = [1, 2, 3].map(sampleCollection);

export const SAMPLE_HERO_IMAGE = {
  url: sampleImage("hero scene", 1600, 1000),
  altText: `${SAMPLE_LABEL} hero scene`,
};

export const SAMPLE_GALLERY = [1, 2, 3].map((index) => ({
  src: sampleImage(`PDP media ${index}`, 1000, 1250),
  alt: `${SAMPLE_LABEL} product media ${index}`,
  width: 1000,
  height: 1250,
}));

export const SAMPLE_CART: CartLike = {
  id: "sample-cart",
  checkoutUrl: null,
  totalQuantity: 2,
  lines: [
    {
      id: "sample-line-1",
      quantity: 2,
      merchandise: {
        id: "sample-variant-1",
        title: `${SAMPLE_LABEL} variant`,
        availableForSale: true,
        price: { amount: "120.00", currencyCode: "USD" },
        image: { url: sampleImage("cart line", 400, 500), altText: `${SAMPLE_LABEL} cart line image` },
        product: { handle: "sample-product-1", title: `${SAMPLE_LABEL} product 1` },
        selectedOptions: [{ name: "Size", value: "Sample" }],
      },
      cost: {
        amountPerQuantity: { amount: "120.00", currencyCode: "USD" },
        totalAmount: { amount: "240.00", currencyCode: "USD" },
      },
    },
  ],
  cost: {
    subtotalAmount: { amount: "240.00", currencyCode: "USD" },
    totalAmount: { amount: "240.00", currencyCode: "USD" },
  },
};
