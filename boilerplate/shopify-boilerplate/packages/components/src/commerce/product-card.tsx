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
  "group relative flex min-w-0 rounded-[var(--ui-radius-card)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)] transition-shadow hover:shadow-[var(--ui-shadow-md)]",
  {
    variants: {
      variant: {
        marketplace: "flex-col gap-3",
        deal: "flex-col gap-3 border border-[var(--ui-border)]",
        compact: "flex-col gap-2",
        editorial: "flex-col gap-3",
        overlay: "flex-col",
        horizontal: "flex-row items-stretch gap-4",
        mini: "flex-row items-center gap-3",
      },
    },
    defaultVariants: { variant: "marketplace" },
  },
);

const mediaVariants = cva("relative overflow-hidden bg-[var(--ui-muted)]", {
  variants: {
    variant: {
      marketplace: "w-full rounded-[var(--ui-radius-card)]",
      deal: "w-full rounded-[var(--ui-radius-card)]",
      compact: "w-full rounded-[var(--ui-radius-card)]",
      editorial: "w-full rounded-[var(--ui-radius-card)]",
      overlay: "w-full rounded-[var(--ui-radius-card)]",
      horizontal: "w-32 shrink-0 rounded-[var(--ui-radius-card)]",
      mini: "h-16 w-16 shrink-0 rounded-[var(--ui-radius-sm)]",
    },
    state: {
      default: "",
      "out-of-stock": "opacity-70",
    },
  },
  defaultVariants: { variant: "marketplace", state: "default" },
});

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
  /** CSS aspect-ratio for the media box. */
  mediaRatio?: string;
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
      mediaRatio = "4 / 3",
      ...props
    },
    ref,
  ) => {
    const priceContent = priceSlot ?? price;
    const isOverlay = variant === "overlay";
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
              "text-xs uppercase tracking-wide",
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
            "line-clamp-2 font-medium leading-snug [overflow-wrap:anywhere] ui-focus-ring",
            isOverlay
              ? "text-[var(--ui-primary-foreground)]"
              : "text-[var(--ui-foreground)]",
          )}
        >
          {title}
        </a>
        {rating ? <div data-slot="product-card-rating">{rating}</div> : null}
        {description ? (
          <p
            data-slot="product-card-description"
            className={cn(
              "line-clamp-2 text-sm [overflow-wrap:anywhere]",
              isOverlay
                ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_85%,transparent)]"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {description}
          </p>
        ) : null}
        {priceContent ? (
          <div data-slot="product-card-price" className="pt-0.5">
            {priceContent}
          </div>
        ) : null}
        {actions ? (
          <div
            data-slot="product-card-actions"
            className="mt-2 flex flex-wrap items-center gap-2"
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
        className={cn(productCardVariants({ variant }), className)}
        {...props}
      >
        <div
          data-slot="product-card-media"
          data-state={state}
          className={mediaVariants({ variant, state })}
          style={{ aspectRatio: mediaRatio }}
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
              srcSet={image.srcSet}
              alt={image.alt}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-[var(--ui-duration-slow)] group-hover:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none"
            />
          </a>

          {isOverlay ? (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,var(--ui-overlay),transparent)]"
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
              className="absolute left-3 top-3 z-10 flex flex-col items-start gap-1"
            >
              {badges}
            </div>
          ) : null}

          {onWishlistToggle ? (
            <div className="absolute right-3 top-3 z-10">
              <IconButton
                variant="floating"
                shape="circle"
                size="sm"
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
                  className="h-4 w-4"
                  fill={wishlistPressed ? "currentColor" : "none"}
                />
              </IconButton>
            </div>
          ) : null}

          {quickAdd ? (
            <div
              data-slot="product-card-quick"
              className="absolute inset-x-3 bottom-3 z-10 flex justify-end opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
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
              variant === "horizontal" || variant === "mini" ? "py-1" : "px-1 pb-1",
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
