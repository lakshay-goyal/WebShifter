import { Card, CardMedia } from "@agency/components";
import { gql, type StorefrontApi } from "@shopify/hydrogen";

import { TextLink } from "./ui";

export const COLLECTION_CARD_PRODUCT_COUNT_LIMIT = 100;

export const COLLECTION_CARD_FRAGMENT = gql(`
  fragment CollectionCard on Collection {
    handle
    title
    image {
      url
      altText
      width
      height
    }
    products(first: 1) {
      nodes {
        featuredImage {
          url
          altText
        }
      }
    }
    productCountProbe: products(first: 100) {
      nodes {
        id
      }
      pageInfo {
        hasNextPage
      }
    }
  }
`);

const COLLECTION_CARD_SHAPE_QUERY = gql(
  `query CollectionCardShape { collections(first: 1) { nodes { ...CollectionCard } } }`,
  [COLLECTION_CARD_FRAGMENT],
);

export type CollectionCardData = StorefrontApi.ResultOf<
  typeof COLLECTION_CARD_SHAPE_QUERY
>["collections"]["nodes"][number];

export type CollectionCardProps = {
  collection: CollectionCardData;
  priority?: boolean;
  productCount?: number;
  useProductImageFallback?: boolean;
};

function productCountText(collection: CollectionCardData, productCount?: number) {
  if (typeof productCount === "number") {
    return `${productCount} ${productCount === 1 ? "product" : "products"}`;
  }

  if (collection.productCountProbe.pageInfo.hasNextPage) {
    return `${COLLECTION_CARD_PRODUCT_COUNT_LIMIT}+ products`;
  }

  const count = collection.productCountProbe.nodes.length;
  return `${count} ${count === 1 ? "product" : "products"}`;
}

export function CollectionCard({
  collection,
  priority = false,
  productCount,
  useProductImageFallback = true,
}: CollectionCardProps) {
  const fallbackImage = useProductImageFallback
    ? (collection.products.nodes[0]?.featuredImage ?? null)
    : null;
  const image = collection.image ?? fallbackImage;
  const imageWidth = collection.image?.width ?? undefined;
  const imageHeight = collection.image?.height ?? undefined;

  return (
    <Card
      variant="plain"
      padding="none"
      className="card group rounded-card relative block overflow-hidden"
      aria-label={collection.title}
      data-testid="collection-card"
    >
      <CardMedia ratio="square" className="rounded-card!">
        {image ? (
          <div className="h-full w-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.04]">
            <img
              src={image.url}
              alt=""
              width={imageWidth}
              height={imageHeight}
              className="h-full w-full object-cover"
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
            />
          </div>
        ) : null}
      </CardMedia>
      <div className="overlay-dark pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="text-interactive-text absolute inset-x-0 bottom-0 z-10 p-4 text-left">
        <h3 className="type-body-lg font-medium">{collection.title}</h3>
        <p className="type-body-sm mt-0.5 opacity-80">
          {productCountText(collection, productCount)}
        </p>
      </div>
      <TextLink
        to={`/collections/${collection.handle}`}
        variant="navigation"
        aria-label={collection.title}
        className="absolute inset-0 z-20 rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-ring)]"
        tabIndex={0}
      >
        <span className="sr-only">{collection.title}</span>
      </TextLink>
    </Card>
  );
}
