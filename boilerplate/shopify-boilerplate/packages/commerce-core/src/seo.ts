import type { ProductLike } from "./types";

export type JsonLd = Record<string, unknown>;

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export function buildBreadcrumbJsonLd(
  items: readonly BreadcrumbItem[],
  origin: string,
): JsonLd {
  const base = origin.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.url, base),
    })),
  };
}

function absoluteUrl(value: string, base: string): string {
  try {
    return new URL(value, `${base}/`).toString();
  } catch {
    return value;
  }
}

export interface ProductOfferInput {
  price: string | number;
  currencyCode: string;
  url: string;
  availability?: "in-stock" | "out-of-stock" | "preorder";
  priceValidUntil?: string;
  sellerName?: string;
}

export interface ProductJsonLdInput {
  name: string;
  description?: string | null;
  handle?: string;
  url: string;
  image?: readonly string[];
  brand?: string | null;
  sku?: string | null;
  offers: readonly ProductOfferInput[];
  aggregateRating?: {
    ratingValue: number;
    reviewCount: number;
    bestRating?: number;
    worstRating?: number;
  } | null;
}

const AVAILABILITY: Record<NonNullable<ProductOfferInput["availability"]>, string> = {
  "in-stock": "https://schema.org/InStock",
  "out-of-stock": "https://schema.org/OutOfStock",
  preorder: "https://schema.org/PreOrder",
};

export function buildProductJsonLd(input: ProductJsonLdInput): JsonLd {
  const json: JsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    url: input.url,
  };
  if (input.description) json.description = input.description;
  if (input.sku) json.sku = input.sku;
  if (input.brand) json.brand = { "@type": "Brand", name: input.brand };
  if (input.image && input.image.length > 0) json.image = [...input.image];
  if (input.offers.length > 0) {
    json.offers = input.offers.map((offer) => ({
      "@type": "Offer",
      price: String(offer.price),
      priceCurrency: offer.currencyCode,
      url: offer.url,
      availability: AVAILABILITY[offer.availability ?? "in-stock"],
      ...(offer.priceValidUntil ? { priceValidUntil: offer.priceValidUntil } : {}),
      ...(offer.sellerName
        ? { seller: { "@type": "Organization", name: offer.sellerName } }
        : {}),
    }));
  }
  if (input.aggregateRating) {
    json.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: input.aggregateRating.ratingValue,
      reviewCount: input.aggregateRating.reviewCount,
      bestRating: input.aggregateRating.bestRating ?? 5,
      worstRating: input.aggregateRating.worstRating ?? 1,
    };
  }
  return json;
}

export function buildProductJsonLdFromProduct(
  product: ProductLike,
  options: {
    url: string;
    currencyCode?: string;
    imageUrls?: readonly string[];
  },
): JsonLd | null {
  const price = product.priceRange?.minVariantPrice;
  if (!price) return null;
  return buildProductJsonLd({
    name: product.title ?? product.handle,
    description: null,
    handle: product.handle,
    url: options.url,
    image: options.imageUrls,
    brand: product.vendor,
    sku: product.variants?.[0]?.sku,
    offers: [
      {
        price: price.amount,
        currencyCode: options.currencyCode ?? price.currencyCode,
        url: options.url,
        availability: product.availableForSale === false ? "out-of-stock" : "in-stock",
      },
    ],
  });
}

export function buildOrganizationJsonLd(input: {
  name: string;
  url: string;
  logo?: string | null;
  sameAs?: readonly string[];
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: input.name,
    url: input.url,
    ...(input.logo ? { logo: input.logo } : {}),
    ...(input.sameAs && input.sameAs.length > 0 ? { sameAs: [...input.sameAs] } : {}),
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

export function buildFaqJsonLd(items: readonly FaqItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildCanonicalUrl(
  origin: string,
  pathname: string,
  options: { keepSearch?: boolean; search?: string } = {},
): string {
  const base = origin.replace(/\/$/, "");
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const search = options.keepSearch ? options.search : undefined;
  return `${base}${path}${search && !search.startsWith("?") ? `?${search}` : (search ?? "")}`;
}

export function buildPageTitle(
  page: string,
  shopName: string,
  options: { separator?: string; order?: "page-first" | "shop-first" } = {},
): string {
  const separator = options.separator ?? " · ";
  return options.order === "shop-first"
    ? `${shopName}${separator}${page}`
    : `${page}${separator}${shopName}`;
}
