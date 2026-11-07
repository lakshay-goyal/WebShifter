import { Badge, Card, CardContent, CardMedia, Price } from "@agency/components";
import { gql, type StorefrontApi } from "@shopify/hydrogen";

import { compareMoney, formatPrice } from "~/lib/money";

import { TextLink } from "./ui";

export const PRODUCT_CARD_FRAGMENT = gql(`
  fragment ProductCard on Product {
    handle
    title
    featuredImage {
      url
      altText
      width
      height
    }
    images(first: 2) {
      nodes {
        url
        altText
      }
    }
    availableForSale
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
    compareAtPriceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
  }
`);

const PRODUCT_CARD_SHAPE_QUERY = gql(
  `query ProductCardShape { products(first: 1) { nodes { ...ProductCard } } }`,
  [PRODUCT_CARD_FRAGMENT],
);

export type ProductCardData = StorefrontApi.ResultOf<
  typeof PRODUCT_CARD_SHAPE_QUERY
>["products"]["nodes"][number];

type ProductCardProps = {
  product: ProductCardData;
  priority?: boolean;
};

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const primaryImage = product.featuredImage ?? product.images.nodes[0] ?? null;
  const hoverImage = product.images.nodes[1] ?? null;
  const price = product.priceRange.minVariantPrice;
  const compareAt = product.compareAtPriceRange.minVariantPrice;
  const onSale = compareMoney(compareAt, price) > 0;
  const badge = !product.availableForSale ? "Sold out" : onSale ? "Sale" : null;

  return (
    <Card
      variant="plain"
      padding="none"
      className="group card flex flex-col gap-2"
      aria-label={product.title}
      data-testid="product-card"
    >
      <CardMedia ratio="square" className="rounded-card! bg-[var(--ui-muted)]">
        {primaryImage ? (
          <div className="h-full w-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.04]">
            <img
              src={primaryImage.url}
              alt={primaryImage.altText ?? product.title}
              className="h-full w-full object-cover"
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
            />
          </div>
        ) : null}
        {hoverImage ? (
          <div className="pointer-events-none absolute inset-0 opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:group-hover:opacity-100">
            <img
              src={hoverImage.url}
              alt={hoverImage.altText ?? ""}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ) : null}
        {badge ? (
          <Badge
            variant="solid"
            tone={product.availableForSale ? "sale" : "neutral"}
            size="sm"
            className="absolute start-2 top-2 z-10"
          >
            {badge}
          </Badge>
        ) : null}
      </CardMedia>
      <CardContent className="flex flex-col gap-0.5 p-0 text-left [&>*+*]:mt-0">
        <h3 className="type-body-sm text-on-surface line-clamp-2 font-medium">
          <TextLink
            to={`/products/${product.handle}`}
            variant="navigation"
            className="card-link text-on-surface hover:no-underline"
          >
            {product.title}
          </TextLink>
        </h3>
        <div className="inline-flex flex-wrap items-baseline gap-2 text-sm">
          <Price
            variant="inline"
            amount={Number.parseFloat(price.amount)}
            formatted={formatPrice(price)}
            compareAt={
              onSale ? Number.parseFloat(compareAt.amount) : undefined
            }
            compareAtFormatted={onSale ? formatPrice(compareAt) : undefined}
            className="text-sm"
          />
        </div>
      </CardContent>
    </Card>
  );
}
