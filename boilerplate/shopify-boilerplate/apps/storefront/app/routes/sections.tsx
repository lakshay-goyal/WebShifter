import {
  CheckCircle,
  Lock,
  Package,
  Price,
  Truck,
} from "@agency/components";
import { gql } from "@shopify/hydrogen";
import { useRouteLoaderData } from "react-router";

import {
  COLLECTION_CARD_FRAGMENT,
  type CollectionCardData,
} from "~/components/CollectionCard";
import { PRODUCT_CARD_FRAGMENT, type ProductCardData } from "~/components/ProductCard";
import {
  BreadcrumbsSection,
  CollectionGridSection,
  FaqSection,
  HeroSection,
  NewsletterSection,
  ProductAccordionSection,
  ProductDetailsSection,
  ProductGallerySection,
  ProductGridSection,
  ProductReviewsSection,
  PromoBannerSection,
  RichTextSection,
  TestimonialsSection,
  TrustBadgesSection,
  ValuePropsSection,
  WishlistButton,
} from "~/components/sections";
import { formatPrice } from "~/lib/money";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { loader as rootLoader } from "~/root";

import type { Route } from "./+types/sections";

const SECTIONS_QUERY = gql(
  `
    query SectionsPreview($country: CountryCode, $language: LanguageCode) @inContext(country:$country, language:$language) {
      products(first: 12, sortKey: CREATED_AT, reverse: true) {
        nodes {
          ...ProductCard
          description
          vendor
        }
      }
      collections(first: 6) {
        nodes {
          ...CollectionCard
          description
        }
      }
    }
  `,
  [PRODUCT_CARD_FRAGMENT, COLLECTION_CARD_FRAGMENT],
);

type PreviewProduct = ProductCardData & {
  description: string | null;
  vendor: string | null;
};
type PreviewCollection = CollectionCardData & { description: string | null };

export function meta({ matches }: Route.MetaArgs) {
  return [
    { title: formatPageTitle("Sections", getShopNameFromRootMatch(matches[0])) },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const storefrontClient = context.get(storefrontClientContext);
  const { data } = await storefrontClient.graphql(SECTIONS_QUERY);
  return {
    products: (data?.products.nodes ?? []) as PreviewProduct[],
    collections: (data?.collections.nodes ?? []) as PreviewCollection[],
    origin: new URL(request.url).origin,
  };
}

const VALUE_PROPS = [
  {
    icon: <Truck />,
    title: "Free shipping",
    description: "Set a threshold per market and reuse the same cart progress UI.",
  },
  {
    icon: <Package />,
    title: "Easy returns",
    description: "Point the returns link at your client's policy page.",
  },
  {
    icon: <Lock />,
    title: "Secure checkout",
    description: "Hydrogen hands off to Shopify's hosted checkout.",
  },
  {
    icon: <CheckCircle />,
    title: "Real inventory",
    description: "Availability and prices always come from the Storefront API.",
  },
];

const FAQ_ITEMS = [
  {
    id: "shipping",
    question: "When will my order ship?",
    answer: "Orders usually leave the warehouse within 1–2 business days.",
  },
  {
    id: "returns",
    question: "What is the return policy?",
    answer: "Unused items can be returned within 30 days of delivery.",
  },
  {
    id: "support",
    question: "How do I contact support?",
    answer: "Use the contact details in the footer or reply to your order email.",
  },
];

const TESTIMONIALS = [
  {
    quote: "The product quality and delivery speed were exactly as described.",
    name: "Sample customer",
    role: "Verified buyer",
    rating: 5,
  },
  {
    quote: "Checkout was quick and the order updates were clear.",
    name: "Sample customer",
    role: "Verified buyer",
    rating: 5,
  },
  {
    quote: "Support answered my sizing question the same day.",
    name: "Sample customer",
    role: "Verified buyer",
    rating: 4,
  },
];

export default function SectionsPreviewRoute({ loaderData }: Route.ComponentProps) {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const shopName = rootData?.shopInfo.name ?? "Store";
  const heroCollection = loaderData.collections[0];
  const heroImage =
    heroCollection?.image ?? heroCollection?.products.nodes[0]?.featuredImage ?? null;
  const product = loaderData.products[0];
  const galleryImages = product
    ? (() => {
        const seen = new Set<string>();
        return [product.featuredImage, ...product.images.nodes].flatMap((image) => {
          if (!image?.url || seen.has(image.url)) return [];
          seen.add(image.url);
          const dimensions = image as { width?: number | null; height?: number | null };
          return [
            {
              src: image.url,
              alt: image.altText ?? product.title,
              width: typeof dimensions.width === "number" ? dimensions.width : undefined,
              height: typeof dimensions.height === "number" ? dimensions.height : undefined,
            },
          ];
        });
      })()
    : [];

  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <PromoBannerSection
        messages={[{ content: `${shopName} — free shipping on qualifying orders` }]}
        dismissible
        storageKey={`${shopName}:preview-promo-dismissed`}
      />
      <HeroSection
        title={heroCollection?.title ?? shopName}
        description={heroCollection?.description || "Section preview with live catalog data."}
        image={heroImage}
        actions={[
          {
            label: "Shop collections",
            to: "/collections",
            variant: "primary",
          },
        ]}
        variant={heroImage ? "overlay" : "minimal"}
        className={heroImage ? "min-h-hero" : "py-16 md:py-20"}
      />
      <BreadcrumbsSection
        items={[{ label: "Home", to: "/" }, { label: "Sections" }]}
        origin={loaderData.origin}
        currentPath="/sections"
      />
      <ProductGridSection
        id="featured-products"
        eyebrow="Product grid section"
        heading="Featured products"
        description="Tune columns, priority images, action and empty state without touching markup."
        products={loaderData.products}
        action={{ label: "View all", to: "/collections" }}
      />
      <CollectionGridSection
        id="featured-collections"
        eyebrow="Collection grid section"
        heading="Shop by collection"
        collections={loaderData.collections}
      />
      {product ? (
        <ProductDetailsSection
          id="product-details"
          breadcrumbs={
            <BreadcrumbsSection
              items={[
                { label: "Home", to: "/" },
                { label: "Products", to: "/collections" },
                { label: product.title },
              ]}
              includeJsonLd={false}
            />
          }
          media={
            <ProductGallerySection
              images={galleryImages}
              variant="thumbnails-bottom"
              ratio="product"
            />
          }
          info={
            <div className="flex flex-col gap-4 pt-4">
              {product.vendor ? (
                <p className="type-body-sm text-on-surface-secondary uppercase">
                  {product.vendor}
                </p>
              ) : null}
              <div className="flex items-start justify-between gap-3">
                <h1 className="type-display text-on-surface">{product.title}</h1>
                <WishlistButton handle={product.handle} />
              </div>
              <Price
                variant="inline"
                amount={Number.parseFloat(product.priceRange.minVariantPrice.amount)}
                formatted={formatPrice(product.priceRange.minVariantPrice)}
              />
              <p className="text-on-surface-secondary text-sm">
                Purchase controls stay route-owned; this section only supplies the layout.
              </p>
              <TrustBadgesSection
                columns={2}
                items={[
                  { icon: <Truck />, title: "Ships in 1–2 days" },
                  { icon: <Package />, title: "30-day returns" },
                  { icon: <Lock />, title: "Secure checkout" },
                  { icon: <CheckCircle />, title: "Real inventory" },
                ]}
              />
              <ProductAccordionSection
                defaultOpen="description"
                items={[
                  {
                    id: "description",
                    title: "Description",
                    content: product.description || "Add the product description here.",
                  },
                  {
                    id: "shipping",
                    title: "Shipping & returns",
                    content: "Configure shipping and returns content per client.",
                  },
                ]}
              />
            </div>
          }
        />
      ) : null}
      <ProductReviewsSection
        id="reviews"
        eyebrow="Reviews section"
        heading="Customer reviews"
        averageRating={4.7}
        totalCount={128}
        distribution={{ 5: 92, 4: 24, 3: 8, 2: 3, 1: 1 }}
        reviews={[
          {
            author: "Sample customer",
            rating: 5,
            title: "Exactly as described",
            body: "Replace these sample reviews with real merchant-approved review data.",
            verified: true,
          },
          {
            author: "Sample customer",
            rating: 4,
            title: "Good value",
            body: "The section supports distribution bars and per-review ratings.",
            verified: true,
          },
        ]}
      />
      <ValuePropsSection
        heading="Why shop with us"
        description="Every item is a configurable slot, not hard-coded copy."
        features={VALUE_PROPS}
        columns={4}
      />
      <FaqSection
        id="faq"
        eyebrow="FAQ section"
        heading="Common questions"
        items={FAQ_ITEMS}
      />
      <TestimonialsSection
        heading="What customers say"
        description="Replace sample testimonials with real merchant-approved reviews."
        items={TESTIMONIALS}
      />
      <RichTextSection
        id="rich-text"
        eyebrow="Rich text section"
        heading="Content that stays editable"
        html="<p>Pass trusted CMS HTML or React children. The section owns spacing and typography.</p>"
      />
      <NewsletterSection
        id="newsletter"
        heading="Join the list"
        description="Wire the form to a real endpoint with <code>actionPath</code> or an <code>onSubmit</code> handler."
        onSubmit={async () => {
          throw new Error("No newsletter endpoint configured in this preview.");
        }}
      />
    </main>
  );
}
