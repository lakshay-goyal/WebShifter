import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

const productSpotlightVariants = cva(
  "min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        split:
          "py-[var(--ui-product-spotlight-space,var(--ui-section-space))]",
        stacked:
          "rounded-[var(--ui-product-spotlight-radius,var(--ui-radius-xl))] bg-[var(--ui-product-spotlight-surface,var(--ui-card))] p-[var(--ui-product-spotlight-padding,1.25rem)] text-[var(--ui-card-foreground)] shadow-[var(--ui-product-spotlight-shadow,var(--ui-shadow-sm))] sm:p-[var(--ui-product-spotlight-padding-desktop,2rem)]",
        editorial:
          "border-y border-[var(--ui-border)] bg-[var(--ui-product-spotlight-surface,var(--ui-background))] py-[var(--ui-product-spotlight-space,var(--ui-section-space))]",
      },
    },
    defaultVariants: { variant: "split" },
  },
);

const titleVariants = cva(
  "m-0 max-w-[var(--ui-product-spotlight-title-width,20ch)] text-balance [font-weight:var(--ui-product-spotlight-title-weight,var(--ui-font-weight-semibold))] leading-[var(--ui-product-spotlight-title-leading,1.08)] tracking-[var(--ui-product-spotlight-title-tracking,-0.02em)] [font-family:var(--ui-product-spotlight-title-font,var(--ui-font-heading))]",
  {
    variants: {
      variant: {
        split:
          "text-[length:var(--ui-product-spotlight-title-size,clamp(2rem,4vw,3.5rem))]",
        stacked:
          "text-[length:var(--ui-product-spotlight-title-size,clamp(1.75rem,3vw,2.75rem))]",
        editorial:
          "max-w-[var(--ui-product-spotlight-title-width,24ch)] text-[length:var(--ui-product-spotlight-title-size,clamp(2.25rem,5vw,4.5rem))]",
      },
    },
    defaultVariants: { variant: "split" },
  },
);

export type ProductSpotlightVariant = NonNullable<
  VariantProps<typeof productSpotlightVariants>["variant"]
>;
export type ProductSpotlightMediaPosition = "start" | "end";
export type ProductSpotlightHeadingTag = "h1" | "h2" | "h3";

export interface ProductSpotlightFeature {
  id?: string;
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}

export interface ProductSpotlightSpec {
  id?: string;
  label: ReactNode;
  value: ReactNode;
}

export interface ProductSpotlightProps
  extends Omit<HTMLAttributes<HTMLElement>, "children" | "title"> {
  variant?: ProductSpotlightVariant;
  /** Changes visual order on wide screens without duplicating media in the DOM. */
  mediaPosition?: ProductSpotlightMediaPosition;
  eyebrow?: ReactNode;
  title: ReactNode;
  titleAs?: ProductSpotlightHeadingTag;
  summary?: ReactNode;
  /** Composed image, video or MediaGallery supplied by the caller. */
  media: ReactNode;
  /** A composed PurchasePanel or concise caller-owned purchase slot. */
  purchase?: ReactNode;
  features?: readonly ProductSpotlightFeature[];
  featuresHeading?: ReactNode;
  specs?: readonly ProductSpotlightSpec[];
  specsHeading?: ReactNode;
  /** Real links or buttons; no action is synthesized by the pattern. */
  actions?: ReactNode;
}

export const ProductSpotlight = forwardRef<HTMLElement, ProductSpotlightProps>(
  (
    {
      className,
      variant = "split",
      mediaPosition = "end",
      eyebrow,
      title,
      titleAs = "h2",
      summary,
      media,
      purchase,
      features,
      featuresHeading = "Product highlights",
      specs,
      specsHeading = "Specifications",
      actions,
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const titleId = `${generatedId}-title`;
    const Heading = titleAs;
    const SectionHeading = titleAs === "h1" ? "h2" : titleAs === "h2" ? "h3" : "h4";

    const headingSlot = (
      <div
        data-slot="product-spotlight-copy"
        className={cn(
          "flex min-w-0 flex-col gap-[var(--ui-product-spotlight-copy-gap,1rem)]",
          variant === "editorial" &&
            "mx-auto w-full max-w-[var(--ui-product-spotlight-intro-width,56rem)]",
        )}
      >
        {eyebrow !== undefined && eyebrow !== null ? (
          <p
            data-slot="product-spotlight-eyebrow"
            className="m-0 text-[length:var(--ui-product-spotlight-eyebrow-size,var(--ui-font-size-xs))] font-semibold uppercase tracking-[var(--ui-product-spotlight-eyebrow-tracking,0.14em)] text-[var(--ui-muted-foreground)]"
          >
            {eyebrow}
          </p>
        ) : null}
        <Heading
          id={titleId}
          data-slot="product-spotlight-title"
          className={titleVariants({ variant })}
        >
          {title}
        </Heading>
        {summary !== undefined && summary !== null ? (
          <div
            data-slot="product-spotlight-summary"
            className="max-w-[var(--ui-product-spotlight-summary-width,58ch)] text-[length:var(--ui-product-spotlight-summary-size,var(--ui-font-size-md))] leading-[var(--ui-product-spotlight-summary-leading,1.7)] text-[var(--ui-muted-foreground)] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
          >
            {summary}
          </div>
        ) : null}
      </div>
    );

    const mediaSlot = (
      <div
        data-slot="product-spotlight-media"
        data-position={mediaPosition}
        className={cn(
          "min-w-0 overflow-hidden rounded-[var(--ui-product-spotlight-media-radius,var(--ui-radius-xl))] bg-[var(--ui-product-spotlight-media-surface,var(--ui-muted))]",
          variant !== "stacked" && mediaPosition === "start" && "lg:order-first",
          variant !== "stacked" && mediaPosition === "end" && "lg:order-last",
          "[&>img]:block [&>img]:w-full [&>video]:block [&>video]:w-full",
        )}
      >
        {media}
      </div>
    );

    const purchaseSlot = purchase !== undefined && purchase !== null ? (
      <div data-slot="product-spotlight-purchase" className="min-w-0">
        {purchase}
      </div>
    ) : null;

    const featuresSlot = features !== undefined && features.length > 0 ? (
      <section data-slot="product-spotlight-features" className="min-w-0">
        <SectionHeading className="m-0 mb-4 text-[var(--ui-font-size-md)] font-semibold text-[var(--ui-foreground)]">
          {featuresHeading}
        </SectionHeading>
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {features.map((feature, index) => (
            <li
              key={feature.id ?? index}
              data-slot="product-spotlight-feature"
              className="flex min-w-0 items-start gap-3"
            >
              {feature.icon !== undefined && feature.icon !== null ? (
                <span
                  data-slot="product-spotlight-feature-icon"
                  aria-hidden="true"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-md)] bg-[var(--ui-product-spotlight-feature-surface,var(--ui-muted))] text-[var(--ui-foreground)] [&_svg]:size-5"
                >
                  {feature.icon}
                </span>
              ) : null}
              <div className="min-w-0">
                <div className="font-medium leading-snug text-[var(--ui-foreground)]">
                  {feature.title}
                </div>
                {feature.description !== undefined && feature.description !== null ? (
                  <div className="mt-1 text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
                    {feature.description}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

    const specsSlot = specs !== undefined && specs.length > 0 ? (
      <section data-slot="product-spotlight-specs" className="min-w-0">
        <SectionHeading className="m-0 mb-3 text-[var(--ui-font-size-md)] font-semibold text-[var(--ui-foreground)]">
          {specsHeading}
        </SectionHeading>
        <dl className="m-0 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
          {specs.map((spec, index) => (
            <div
              key={spec.id ?? index}
              data-slot="product-spotlight-spec"
              className="grid min-w-0 gap-1 py-3 sm:grid-cols-[minmax(7rem,0.7fr)_minmax(0,1.3fr)] sm:gap-4"
            >
              <dt className="text-sm text-[var(--ui-muted-foreground)]">{spec.label}</dt>
              <dd className="m-0 min-w-0 text-sm font-medium text-[var(--ui-foreground)]">
                {spec.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    ) : null;

    const actionsSlot = actions !== undefined && actions !== null ? (
      <div
        data-slot="product-spotlight-actions"
        className="flex min-w-0 flex-wrap items-center gap-3"
      >
        {actions}
      </div>
    ) : null;

    const hasSupportingContent =
      (purchase !== undefined && purchase !== null) ||
      (features !== undefined && features.length > 0) ||
      (specs !== undefined && specs.length > 0) ||
      (actions !== undefined && actions !== null);

    const supportingContent = (
      <>
        {purchaseSlot}
        {featuresSlot}
        {specsSlot}
        {actionsSlot}
      </>
    );

    return (
      <section
        ref={ref}
        data-slot="product-spotlight"
        data-variant={variant}
        data-media-position={mediaPosition}
        aria-labelledby={ariaLabelledBy ?? titleId}
        className={cn(productSpotlightVariants({ variant }), className)}
        {...props}
      >
        {variant === "split" ? (
          <div
            data-slot="product-spotlight-main"
            data-layout={variant}
            className="grid min-w-0 items-center gap-[var(--ui-product-spotlight-gap,2rem)] lg:grid-cols-2 lg:gap-x-[var(--ui-product-spotlight-column-gap,4rem)]"
          >
            <div className="flex min-w-0 flex-col gap-[var(--ui-product-spotlight-content-gap,1.75rem)]">
              {headingSlot}
              {supportingContent}
            </div>
            {mediaSlot}
          </div>
        ) : variant === "stacked" ? (
          <div
            data-slot="product-spotlight-main"
            data-layout={variant}
            className="mx-auto flex w-full max-w-[var(--ui-product-spotlight-stacked-width,64rem)] min-w-0 flex-col gap-[var(--ui-product-spotlight-content-gap,1.75rem)]"
          >
            {headingSlot}
            {mediaSlot}
            {supportingContent}
          </div>
        ) : (
          <div
            data-slot="product-spotlight-main"
            data-layout={variant}
            className="flex min-w-0 flex-col gap-[var(--ui-product-spotlight-gap,2.5rem)]"
          >
            {headingSlot}
            <div
              className={cn(
                "grid min-w-0 items-start gap-[var(--ui-product-spotlight-gap,2rem)] lg:gap-x-[var(--ui-product-spotlight-column-gap,4rem)]",
                hasSupportingContent &&
                  "lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]",
              )}
            >
              {mediaSlot}
              {hasSupportingContent ? (
                <div className="flex min-w-0 flex-col gap-[var(--ui-product-spotlight-content-gap,1.75rem)]">
                  {supportingContent}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </section>
    );
  },
);
ProductSpotlight.displayName = "ProductSpotlight";

export { productSpotlightVariants };
