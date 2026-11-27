import {
  Badge,
  Card,
  CardContent,
  CardMedia,
  Price,
  responsiveSrcSet,
  shopifyImageUrl,
} from "@agency/components";
import { readableForeground } from "@agency/commerce-core";
import type { CSSProperties } from "react";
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
        width
        height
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
  /**
   * Colour-block field (#rrggbb) behind the product, as in bold DTC grids.
   * Text colour is derived for contrast; cutouts are contained, not cropped.
   */
  tone?: string;
  /** `sizes` for the grid column this card renders in. */
  sizes?: string;
};

/**
 * Colour-block card style. Components read `--ui-*` ink tokens (Price uses
 * `--ui-foreground` / `--ui-muted-foreground`), so setting `color` alone leaves
 * the price in the page ink, unreadable on dark tones. Re-point every ink token
 * at the readable foreground, as the components-package ProductCard does. Muted
 * ink uses the full foreground (not a 78% mix) so compare-at prices keep the
 * 4.5:1 contrast the home-layout parser guarantees for `cardTones`.
 */
export function productCardToneStyle(tone: string): CSSProperties {
  const foreground = readableForeground(tone);
  return {
    "--ui-card": tone,
    "--ui-muted": tone,
    "--ui-foreground": foreground,
    "--ui-card-foreground": foreground,
    "--ui-muted-foreground": foreground,
    background: tone,
    color: foreground,
  } as CSSProperties;
}

const DEFAULT_CARD_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

export function ProductCard({
  product,
  priority = false,
  tone,
  sizes = DEFAULT_CARD_SIZES,
}: ProductCardProps) {
  const primaryImage = product.featuredImage ?? product.images.nodes[0] ?? null;
  const hoverImage = product.images.nodes[1] ?? null;
  const price = product.priceRange.minVariantPrice;
  const compareAt = product.compareAtPriceRange.minVariantPrice;
  const onSale = compareMoney(compareAt, price) > 0;
  const badge = !product.availableForSale ? "Sold out" : onSale ? "Sale" : null;
  const fit = tone ? "object-contain p-[8%]" : "object-cover";
  const toneStyle = tone ? productCardToneStyle(tone) : undefined;

  return (
    <Card
      variant="plain"
      padding="none"
      className={`group card flex flex-col gap-0 ${tone ? "rounded-card overflow-hidden pb-4 [&_.text-on-surface]:text-inherit" : ""}`}
      style={toneStyle}
      data-tone={tone ? "block" : undefined}
      aria-label={product.title}
      data-testid="product-card"
    >
      <CardMedia ratio="product" className={`${tone ? "rounded-none!" : "rounded-card!"} bg-[var(--ui-muted)]`}>
        {primaryImage ? (
          <div className="h-full w-full motion-safe:transition-transform motion-safe:duration-[450ms] motion-safe:ease-[var(--ease-ui)] motion-safe:group-hover:scale-[1.035]">
            <img
              src={shopifyImageUrl(primaryImage.url, 640)}
              srcSet={responsiveSrcSet(primaryImage.url, {
                widths: [320, 480, 640, 800, 1080],
                intrinsicWidth: primaryImage.width,
              })}
              sizes={sizes}
              width={primaryImage.width ?? undefined}
              height={primaryImage.height ?? undefined}
              alt={primaryImage.altText ?? product.title}
              className={`h-full w-full ${fit}`}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
            />
          </div>
        ) : null}
        {hoverImage ? (
          <div className="pointer-events-none absolute inset-0 opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:group-hover:opacity-100">
            <img
              src={shopifyImageUrl(hoverImage.url, 640)}
              srcSet={responsiveSrcSet(hoverImage.url, {
                widths: [320, 480, 640, 800, 1080],
                intrinsicWidth: hoverImage.width,
              })}
              sizes={sizes}
              alt={hoverImage.altText ?? ""}
              className={`h-full w-full ${fit}`}
              loading="lazy"
              decoding="async"
            />
          </div>
        ) : null}
        {badge ? (
          <Badge
            variant="solid"
            tone={product.availableForSale ? "sale" : "neutral"}
            size="sm"
            className="absolute start-2 top-2 z-10 rounded-[var(--radius-sm)] px-2 text-[0.6875rem] font-bold tracking-[0.03em] uppercase shadow-[var(--shadow-sm)]"
          >
            {badge}
          </Badge>
        ) : null}
      </CardMedia>
      <CardContent className={`flex flex-col gap-1 ${tone ? "px-4" : "px-1"} pt-3 text-left [&>*+*]:mt-0`}>
        <h3 className="text-on-surface line-clamp-2 min-h-[2.7em] text-sm leading-[1.35] font-medium">
          <TextLink
            to={`/products/${product.handle}`}
            variant="navigation"
            className="card-link text-on-surface hover:underline hover:underline-offset-[0.15em]"
          >
            {product.title}
          </TextLink>
        </h3>
        <div className="inline-flex flex-wrap items-baseline gap-2 text-[0.9375rem] font-semibold">
          <Price
            variant="inline"
            amount={Number.parseFloat(price.amount)}
            formatted={formatPrice(price)}
            compareAt={
              onSale ? Number.parseFloat(compareAt.amount) : undefined
            }
            compareAtFormatted={onSale ? formatPrice(compareAt) : undefined}
            className="text-[0.9375rem] font-semibold"
          />
        </div>
      </CardContent>
    </Card>
  );
}
