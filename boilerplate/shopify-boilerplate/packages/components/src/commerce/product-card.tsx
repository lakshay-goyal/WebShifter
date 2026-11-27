import { cva } from "class-variance-authority";
import {
  forwardRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Heart } from "../icons";
import { IconButton } from "../actions/icon-button";
import { responsiveSrcSet } from "../lib/responsive-image";

export type ProductCardVariant =
  | "marketplace"
  | "deal"
  | "compact"
  | "editorial"
  | "overlay"
  | "horizontal"
  | "mini";
export type ProductCardState = "default" | "out-of-stock";

export interface ProductCardImage {
  src: string;
  alt: string;
  srcSet?: string;
}

const productCardVariants = cva(
  "group relative flex min-w-0 flex-col text-[var(--ui-card-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        marketplace: "gap-2",
        deal: "gap-2",
        compact: "gap-1",
        editorial: "gap-3",
        overlay: "gap-0",
        horizontal:
          "flex-row items-start gap-4 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-3",
        mini: "flex-row items-center gap-3 p-2",
      },
    },
    defaultVariants: { variant: "marketplace" },
  },
);

const mediaVariants = cva(
  "relative min-w-0 overflow-hidden rounded-[var(--ui-radius-card)] bg-[var(--ui-muted)]",
  {
    variants: {
      variant: {
        marketplace: "w-full",
        deal: "w-full",
        compact: "w-full",
        editorial: "w-full",
        overlay: "w-full",
        horizontal: "w-28 shrink-0",
        mini: "h-14 w-14 shrink-0 rounded-[var(--ui-radius-sm)]",
      },
      state: {
        default: "",
        "out-of-stock": "opacity-55",
      },
    },
    defaultVariants: { variant: "marketplace", state: "default" },
  },
);

const MEDIA_RATIO: Record<ProductCardVariant, string> = {
  marketplace: "4 / 5",
  deal: "1 / 1",
  compact: "4 / 5",
  editorial: "4 / 5",
  overlay: "4 / 5",
  horizontal: "1 / 1",
  mini: "1 / 1",
};

export interface ProductCardProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "title"> {
  variant?: ProductCardVariant;
  state?: ProductCardState;
  href: string;
  image: ProductCardImage;
  title: string;
  vendor?: string;
  /** Compose with `Price`. */
  price?: ReactNode;
  /** Takes precedence over `price` when both are supplied. */
  priceSlot?: ReactNode;
  /** Compose with `Rating`. */
  rating?: ReactNode;
  /** Compose with `Badge`; two visible flags are the documented maximum. */
  badges?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Quick-view or quick-add control revealed on hover and focus. */
  quickAdd?: ReactNode;
  onWishlistToggle?: (pressed: boolean) => void;
  wishlistPressed?: boolean;
  wishlistLabel?: string;
  /** CSS aspect-ratio for the media box. Defaults to the variant's ratio. */
  mediaRatio?: string;
  /**
   * Colour-block card: any CSS colour painted behind the product (and the
   * card body), as in bold DTC grids where every flavour has its own field.
   * Pass `toneForeground` when the field is dark so text stays readable.
   */
  tone?: string;
  toneForeground?: string;
  /** `contain` suits cutouts on a colour field; defaults to cover, or contain with a tone. */
  mediaFit?: "cover" | "contain";
  /** `sizes` for the card image srcset. */
  imageSizes?: string;
  /** Above-the-fold card: eager load with high fetch priority. */
  priority?: boolean;
}

export const ProductCard = forwardRef<HTMLDivElement, ProductCardProps>(
  (
    {
      className,
      variant = "marketplace",
      state = "default",
      href,
      image,
      title,
      vendor,
      price,
      priceSlot,
      rating,
      badges,
      description,
      actions,
      quickAdd,
      onWishlistToggle,
      wishlistPressed = false,
      wishlistLabel,
      mediaRatio,
      tone,
      toneForeground,
      mediaFit,
      imageSizes = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
      priority = false,
      style,
      ...props
    },
    ref,
  ) => {
    const fit = mediaFit ?? (tone ? "contain" : "cover");
    const srcSet = image.srcSet ?? responsiveSrcSet(image.src);
    const toneStyle = tone
      ? ({
          "--ui-card": tone,
          "--ui-muted": tone,
          ...(toneForeground
            ? {
                "--ui-foreground": toneForeground,
                "--ui-card-foreground": toneForeground,
                "--ui-muted-foreground": `color-mix(in oklab, ${toneForeground} 78%, transparent)`,
              }
            : {}),
        } as CSSProperties)
      : undefined;
    const priceContent = priceSlot ?? price;
    const isOverlay = variant === "overlay";
    const isHorizontal = variant === "horizontal" || variant === "mini";
    const overlayStyle = isOverlay
      ? ({
          "--ui-foreground": "var(--ui-primary-foreground)",
          "--ui-muted-foreground":
            "color-mix(in oklab, var(--ui-primary-foreground) 78%, transparent)",
          "--ui-sale": "var(--ui-sale-foreground)",
        } as CSSProperties)
      : undefined;

    const body = (
      <>
        {vendor ? (
          <span
            data-slot="product-card-vendor"
            className={cn(
              "text-[0.6875rem] font-medium uppercase tracking-[0.06em]",
              isOverlay
                ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_80%,transparent)]"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {vendor}
          </span>
        ) : null}
        <a
          data-slot="product-card-title"
          href={href}
          className={cn(
            "line-clamp-2 min-h-[2.7em] text-sm font-medium leading-[1.35] [overflow-wrap:anywhere] ui-focus-ring hover:underline hover:underline-offset-[0.15em]",
            variant === "compact" && "min-h-0",
            variant === "mini" && "line-clamp-1 min-h-0",
            isOverlay
              ? "text-[var(--ui-primary-foreground)]"
              : "text-[var(--ui-foreground)]",
          )}
        >
          {title}
        </a>
        {rating ? (
          <div data-slot="product-card-rating" className="[&_[data-slot=rating]]:text-xs">
            {rating}
          </div>
        ) : null}
        {description ? (
          <p
            data-slot="product-card-description"
            className={cn(
              "line-clamp-2 text-xs leading-relaxed [overflow-wrap:anywhere]",
              isOverlay
                ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_85%,transparent)]"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {description}
          </p>
        ) : null}
        {priceContent ? (
          <div
            data-slot="product-card-price"
            className="text-[0.9375rem] font-semibold [&_[data-slot=price]]:text-[0.9375rem] [&_[data-slot=price-current]]:font-semibold"
          >
            {priceContent}
          </div>
        ) : null}
        {actions ? (
          <div
            data-slot="product-card-actions"
            className="mt-1 flex flex-wrap items-center gap-2 [&_[data-slot=button]]:w-full [&_[data-slot=button]]:border [&_[data-slot=button]]:border-[var(--ui-border-strong)] [&_[data-slot=button]]:bg-[var(--ui-card)] [&_[data-slot=button]]:text-[var(--ui-foreground)] [&_[data-slot=button]]:shadow-none [&_[data-slot=button]]:hover:border-[var(--ui-foreground)] [&_[data-slot=button]]:hover:bg-[var(--ui-foreground)] [&_[data-slot=button]]:hover:text-[var(--ui-background)]"
          >
            {actions}
          </div>
        ) : null}
      </>
    );

    return (
      <div
        ref={ref}
        data-slot="product-card"
        data-variant={variant}
        data-state={state}
        data-tone={tone ? "block" : undefined}
        className={cn(
          productCardVariants({ variant }),
          tone && "overflow-hidden rounded-[var(--ui-radius-card)] bg-[var(--ui-card)] pb-4 [&>[data-slot=product-card-body]]:px-4 [&>[data-slot=product-card-media]]:rounded-none",
          className,
        )}
        style={{ ...toneStyle, ...style }}
        {...props}
      >
        <div
          data-slot="product-card-media"
          data-state={state}
          className={mediaVariants({ variant, state })}
          style={{ aspectRatio: mediaRatio ?? MEDIA_RATIO[variant] }}
        >
          <a
            href={href}
            tabIndex={-1}
            aria-hidden="true"
            data-slot="product-card-media-link"
            className="block h-full w-full"
          >
            <img
              data-slot="product-card-image"
              src={image.src}
              srcSet={srcSet}
              sizes={srcSet ? imageSizes : undefined}
              alt={image.alt}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : undefined}
              decoding="async"
              className={cn(
                "block h-full w-full transition-transform duration-[450ms] ease-[var(--ui-ease)] group-hover:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none",
                fit === "contain" ? "object-contain p-[8%]" : "object-cover",
              )}
              data-fit={fit}
            />
          </a>

          {isOverlay ? (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--ui-foreground)_80%,transparent),transparent)]"
              />
              <div
                data-slot="product-card-overlay"
                style={overlayStyle}
                className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4"
              >
                {body}
              </div>
            </>
          ) : null}

          {badges ? (
            <div
              data-slot="product-card-badges"
              className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-3.5rem)] min-w-0 flex-col items-start gap-1 [&_[data-slot=badge]]:rounded-[var(--ui-radius-sm)] [&_[data-slot=badge]]:px-2 [&_[data-slot=badge]]:text-[0.6875rem] [&_[data-slot=badge]]:font-bold [&_[data-slot=badge]]:uppercase [&_[data-slot=badge]]:tracking-[0.03em] [&_[data-slot=badge]]:shadow-[var(--ui-shadow-sm)]"
            >
              {badges}
            </div>
          ) : null}

          {onWishlistToggle ? (
            <div className="absolute right-2 top-2 z-10">
              <IconButton
                variant="floating"
                shape="circle"
                size="sm"
                className="border-0! bg-[color-mix(in_srgb,var(--ui-card)_92%,transparent)]! text-[var(--ui-foreground)]! shadow-[var(--ui-shadow-sm)] backdrop-blur-[6px] transition-transform hover:scale-[1.06] hover:bg-[var(--ui-card)]!"
                label={
                  wishlistLabel ??
                  (wishlistPressed
                    ? `Remove ${title} from wishlist`
                    : `Save ${title} to wishlist`)
                }
                aria-pressed={wishlistPressed}
                onClick={() => onWishlistToggle(!wishlistPressed)}
              >
                <Heart
                  className="h-[1.125rem] w-[1.125rem]"
                  fill={wishlistPressed ? "currentColor" : "none"}
                />
              </IconButton>
            </div>
          ) : null}

          {quickAdd ? (
            <div
              data-slot="product-card-quick"
              className="absolute inset-x-2 bottom-2 z-10 flex justify-end opacity-100 transition-[opacity,transform] duration-[var(--ui-duration)] md:translate-y-1 md:opacity-0 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-hover:translate-y-0 md:group-hover:opacity-100 [&_[data-slot=button]]:bg-[color-mix(in_srgb,var(--ui-card)_94%,transparent)] [&_[data-slot=button]]:text-[var(--ui-foreground)] [&_[data-slot=button]]:shadow-[var(--ui-shadow-sm)] [&_[data-slot=button]]:backdrop-blur-[8px]"
            >
              {quickAdd}
            </div>
          ) : null}
        </div>

        {!isOverlay ? (
          <div
            data-slot="product-card-body"
            className={cn(
              "flex min-w-0 flex-1 flex-col gap-1",
              isHorizontal ? "py-0" : "px-1 pt-3",
            )}
          >
            {body}
          </div>
        ) : null}
      </div>
    );
  },
);
ProductCard.displayName = "ProductCard";

export { productCardVariants, mediaVariants as productCardMediaVariants };
