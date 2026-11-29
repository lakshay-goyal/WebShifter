import { Badge } from "@agency/components";
import { readableForeground } from "@agency/commerce-core";
import type { CSSProperties } from "react";
import { gql, type StorefrontApi } from "@shopify/hydrogen";
import { Link } from "react-router";

import { compareMoney, isProvisionalPrice } from "~/lib/money";
import { catalogImageSources, isPlaceholderImage } from "~/signature/images";
import { ArcGlyph, SwivelArc } from "~/signature/motifs";
import { metafieldList, modelCode, rangeSurface, rangeWord } from "~/signature/range-facts";

import { ProductImagePlaceholder } from "./ProductImagePlaceholder";
import { ProductPrice } from "./ProductPrice";

export const PRODUCT_CARD_FRAGMENT = gql(`
  fragment ProductCard on Product {
    handle
    title
    productType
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
    # The model code (HF-001) printed on the card's code chip.
    selectedOrFirstAvailableVariant {
      sku
    }
    # "provisional" marks a placeholder price that renders "Price on request".
    priceStatus: metafield(namespace: "custom", key: "price_status") {
      value
    }
    # "coming_soon" renders the honest empty-seat placeholder.
    mediaStatus: metafield(namespace: "custom", key: "media_status") {
      value
    }
    materialFamily: metafield(namespace: "custom", key: "material_family") {
      value
    }
    colourFamily: metafield(namespace: "custom", key: "colour_family") {
      value
    }
  }
`);

const PRODUCT_CARD_SHAPE_QUERY = gql(
  `query ProductCardShape { products(first: 1) { nodes { ...ProductCard } } }`,
  [PRODUCT_CARD_FRAGMENT],
);

type ProductCardQueryNode = StorefrontApi.ResultOf<
  typeof PRODUCT_CARD_SHAPE_QUERY
>["products"]["nodes"][number];

type OptionalCardFields =
  | "priceStatus"
  | "productType"
  | "selectedOrFirstAvailableVariant"
  | "mediaStatus"
  | "materialFamily"
  | "colourFamily";

/** Signature fields are optional so hand-built fixtures without them stay valid. */
export type ProductCardData = Omit<ProductCardQueryNode, OptionalCardFields> &
  Partial<Pick<ProductCardQueryNode, OptionalCardFields>>;

type ProductCardProps = {
  product: ProductCardData;
  priority?: boolean;
  /**
   * Merchant colour-block field (#rrggbb) for the card stage (home layout
   * `cardTones`). Text colour is derived for contrast.
   */
  tone?: string;
  /** `sizes` for the grid column this card renders in. */
  sizes?: string;
  /** Double-width feature card that breaks the grid rhythm. */
  feature?: boolean;
};

/**
 * Colour-block card style. Components read `--ui-*` ink tokens (Price uses
 * `--ui-foreground` / `--ui-muted-foreground`), so setting `color` alone leaves
 * the price in the page ink, unreadable on dark tones. Re-point every ink token
 * at the readable foreground. Muted ink uses the full foreground (not a 78%
 * mix) so compare-at prices keep the 4.5:1 contrast the home-layout parser
 * guarantees for `cardTones`.
 */
export function productCardToneStyle(tone: string): CSSProperties {
  const foreground = readableForeground(tone);
  return {
    "--ui-card": tone,
    "--ui-muted": tone,
    "--ui-foreground": foreground,
    "--ui-card-foreground": foreground,
    "--ui-muted-foreground": foreground,
    "--stage": tone,
    background: tone,
    color: foreground,
  } as CSSProperties;
}

const DEFAULT_CARD_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 60vw";

/** "Executive chairs · Faux leather · Grey" from the product's real facets. */
export function productCardMeta(product: ProductCardData): string {
  const material = metafieldList(product.materialFamily)[0];
  const colour = metafieldList(product.colourFamily)[0];
  return [product.productType, material, colour && colour !== "Other" ? colour : null]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Caramel-arc product card: the studio shot (multiply) standing on an
 * elliptical plinth inside a 2px-ink arch-top stage tinted by its range, an
 * HF-code mono pill, the title and the honest price line. The swivel arc
 * draws around the chair on hover/focus (static under reduced motion).
 */
export function ProductCard({
  product,
  priority = false,
  tone,
  sizes = DEFAULT_CARD_SIZES,
  feature = false,
}: ProductCardProps) {
  const image = product.featuredImage ?? product.images.nodes[0] ?? null;
  const placeholder = isPlaceholderImage(image, product.mediaStatus);
  const price = product.priceRange.minVariantPrice;
  const compareAt = product.compareAtPriceRange.minVariantPrice;
  const provisional = isProvisionalPrice(price, product.priceStatus);
  const onSale = !provisional && compareMoney(compareAt, price) > 0;
  const badge = !product.availableForSale ? "Sold out" : onSale ? "Sale" : null;
  const code = modelCode(product);
  const meta = productCardMeta(product);
  const sources = image && !placeholder ? catalogImageSources(image, feature ? 1080 : 640) : null;
  const href = `/products/${product.handle}`;

  return (
    <article
      className={`ca-card${feature ? " ca-card--feature" : ""}`}
      data-surface={rangeSurface(product.productType)}
      data-tone={tone ? "block" : undefined}
      aria-label={product.title}
      data-testid="product-card"
    >
      <Link className="ca-card-link" to={href} prefetch="intent">
        <div className="ca-card-stage" style={tone ? productCardToneStyle(tone) : undefined}>
          <span className="ca-plinth" aria-hidden="true" />
          <SwivelArc className="ca-card-arc" animate={false} />
          {sources && image ? (
            <img
              className="ca-card-img ca-multiply"
              src={sources.src}
              srcSet={sources.srcSet}
              sizes={feature ? "(min-width: 768px) 45vw, 86vw" : sizes}
              width={image.width ?? undefined}
              height={image.height ?? undefined}
              alt={image.altText ?? product.title}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
            />
          ) : (
            <ProductImagePlaceholder label={`Image coming soon: ${product.title}`} />
          )}
          {code ? <span className="ca-code">{code}</span> : null}
          {badge ? (
            <Badge variant="solid" tone={product.availableForSale ? "sale" : "neutral"} size="sm" className="ca-card-badge">
              {badge}
            </Badge>
          ) : null}
          {feature && product.productType ? (
            <span className="ca-card-word" aria-hidden="true">
              {rangeWord(product.productType)}
            </span>
          ) : null}
        </div>
        <div className="ca-card-body">
          <h3 className="ca-card-title">{product.title}</h3>
          {meta ? <p className="ca-card-meta">{meta}</p> : null}
          <div className="ca-card-price">
            <ArcGlyph />
            <ProductPrice
              variant="inline"
              price={price}
              compareAtPrice={onSale ? compareAt : null}
              priceStatus={product.priceStatus}
            />
          </div>
        </div>
      </Link>
    </article>
  );
}
