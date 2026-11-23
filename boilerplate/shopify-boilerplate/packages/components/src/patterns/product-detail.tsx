import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const productDetailVariants = cva(
  "min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        split: "",
        stacked: "",
        editorial:
          "border-y border-[var(--ui-border)] bg-[var(--ui-product-detail-surface,var(--ui-background))] py-[var(--ui-product-detail-space,var(--ui-section-space))]",
      },
    },
    defaultVariants: { variant: "split" },
  },
);

export type ProductDetailVariant = NonNullable<
  VariantProps<typeof productDetailVariants>["variant"]
>;
export type ProductDetailMediaPosition = "start" | "end";

export interface ProductDetailProps
  extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  variant?: ProductDetailVariant;
  /** Visual desktop position only; source order never puts a second media copy in the DOM. */
  mediaPosition?: ProductDetailMediaPosition;
  /** Applies from the large breakpoint and does not change mobile reading order. */
  mediaSticky?: boolean;
  /** Applies to the purchase slot only, not the entire information column. */
  purchaseSticky?: boolean;
  /** Composed Breadcrumbs or any caller-owned navigation trail. */
  breadcrumbs?: ReactNode;
  /** Product imagery or a composed MediaGallery. */
  media: ReactNode;
  /** Product identity, title, rating and merchandising copy; no pricing is inferred here. */
  info: ReactNode;
  /** A composed PurchasePanel or other caller-owned purchase UI. */
  purchase?: ReactNode;
  /** Structured description, specifications, accordions or other product information. */
  details?: ReactNode;
  /** Related-product content supplied by the caller, not generated recommendations. */
  recommendations?: ReactNode;
  mediaLabel?: string;
  purchaseLabel?: string;
  detailsLabel?: string;
  recommendationsLabel?: string;
}

export const ProductDetail = forwardRef<HTMLElement, ProductDetailProps>(
  (
    {
      className,
      variant = "split",
      mediaPosition = "start",
      mediaSticky = false,
      purchaseSticky = false,
      breadcrumbs,
      media,
      info,
      purchase,
      details,
      recommendations,
      mediaLabel = "Product media",
      purchaseLabel = "Purchase options",
      detailsLabel = "Product information",
      recommendationsLabel = "Recommended products",
      "aria-label": ariaLabel,
      ...props
    },
    ref,
  ) => {
    const mediaSlot = (
      <div
        data-slot="product-detail-media"
        data-position={mediaPosition}
        data-sticky={mediaSticky ? "true" : undefined}
        role="group"
        aria-label={mediaLabel}
        className={cn(
          "min-w-0",
          mediaSticky &&
            "lg:sticky lg:top-[var(--ui-product-detail-sticky-offset,1.5rem)] lg:self-start",
          variant === "split" && mediaPosition === "start" && "lg:order-first",
          variant === "split" && mediaPosition === "end" && "lg:order-last",
          variant === "editorial" && mediaPosition === "end" && "lg:order-last",
        )}
      >
        {media}
      </div>
    );

    const infoSlot = (
      <div
        data-slot="product-detail-info"
        className={cn(
          "min-w-0",
          variant === "editorial" &&
            "mx-auto w-full max-w-[var(--ui-product-detail-intro-width,52rem)]",
        )}
      >
        {info}
      </div>
    );

    const purchaseSlot = purchase !== undefined && purchase !== null ? (
      <section
        data-slot="product-detail-purchase"
        data-sticky={purchaseSticky ? "true" : undefined}
        aria-label={purchaseLabel}
        className={cn(
          "min-w-0",
          purchaseSticky &&
            "lg:sticky lg:top-[var(--ui-product-detail-sticky-offset,1.5rem)] lg:self-start",
        )}
      >
        {purchase}
      </section>
    ) : null;

    const detailsSlot = details !== undefined && details !== null ? (
      <section
        data-slot="product-detail-details"
        aria-label={detailsLabel}
        className={cn(
          "min-w-0",
          variant === "editorial" &&
            "border-t border-[var(--ui-border)] pt-[var(--ui-product-detail-detail-space,2rem)]",
        )}
      >
        {details}
      </section>
    ) : null;

    let composition: ReactNode;

    if (variant === "editorial") {
      composition = (
        <div
          data-slot="product-detail-main"
          data-layout={variant}
          className="flex min-w-0 flex-col gap-[var(--ui-product-detail-gap,2rem)]"
        >
          {infoSlot}
          <div
            className={cn(
              "grid min-w-0 items-start gap-[var(--ui-product-detail-gap,2rem)] lg:gap-x-[var(--ui-product-detail-column-gap,3rem)]",
              purchaseSlot !== null &&
                "lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]",
            )}
          >
            {mediaSlot}
            {purchaseSlot}
          </div>
          {detailsSlot}
        </div>
      );
    } else if (variant === "stacked") {
      composition = (
        <div
          data-slot="product-detail-main"
          data-layout={variant}
          className="mx-auto flex w-full max-w-[var(--ui-product-detail-stacked-width,64rem)] min-w-0 flex-col gap-[var(--ui-product-detail-gap,2rem)]"
        >
          {mediaSlot}
          {infoSlot}
          {purchaseSlot}
          {detailsSlot}
        </div>
      );
    } else {
      composition = (
        <div
          data-slot="product-detail-main"
          data-layout={variant}
          className="grid min-w-0 items-start gap-[var(--ui-product-detail-gap,2rem)] lg:grid-cols-[minmax(0,1.08fr)_minmax(20rem,0.92fr)] lg:gap-x-[var(--ui-product-detail-column-gap,3rem)]"
        >
          {mediaSlot}
          <div className="flex min-w-0 flex-col gap-[var(--ui-product-detail-content-gap,1.75rem)]">
            {infoSlot}
            {purchaseSlot}
            {detailsSlot}
          </div>
        </div>
      );
    }

    return (
      <section
        ref={ref}
        data-slot="product-detail"
        data-variant={variant}
        data-media-position={mediaPosition}
        aria-label={ariaLabel ?? "Product details"}
        className={cn(productDetailVariants({ variant }), className)}
        {...props}
      >
        {breadcrumbs !== undefined && breadcrumbs !== null ? (
          <div
            data-slot="product-detail-breadcrumbs"
            className="mb-[var(--ui-product-detail-breadcrumb-space,1.5rem)] min-w-0"
          >
            {breadcrumbs}
          </div>
        ) : null}
        {composition}
        {recommendations !== undefined && recommendations !== null ? (
          <section
            data-slot="product-detail-recommendations"
            aria-label={recommendationsLabel}
            className="mt-[var(--ui-product-detail-recommendation-space,3rem)] min-w-0 border-t border-[var(--ui-border)] pt-[var(--ui-product-detail-recommendation-space,3rem)]"
          >
            {recommendations}
          </section>
        ) : null}
      </section>
    );
  },
);
ProductDetail.displayName = "ProductDetail";

export { productDetailVariants };
