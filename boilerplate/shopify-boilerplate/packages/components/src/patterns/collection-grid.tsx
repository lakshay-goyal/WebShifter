import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Image } from "../content";
import { Container } from "../layouts";
import { cn } from "../lib/cn";

const collectionGridVariants = cva("min-w-0", {
  variants: {
    variant: {
      grid: "",
      mosaic: "",
      rail: "",
      minimal: "",
    },
  },
  defaultVariants: { variant: "grid" },
});

export type CollectionGridVariant = NonNullable<
  VariantProps<typeof collectionGridVariants>["variant"]
>;
export type CollectionGridRatio = "square" | "portrait" | "wide";
export type CollectionGridHeadingTag = "h2" | "h3" | "h4";

export interface CollectionGridImage {
  src: string;
  /** Describe the collection image; use an empty string only when decorative. */
  alt: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export type CollectionGridMedia = CollectionGridImage | ReactNode;

export interface CollectionGridItem {
  /** Stable key supplied by the collection adapter. */
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  image?: CollectionGridMedia;
  count?: number;
  /** Optional localized replacement for the neutral "N items" count. */
  countLabel?: ReactNode;
  href: string;
}

export interface CollectionGridProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: CollectionGridVariant;
  collections: readonly CollectionGridItem[];
  heading?: ReactNode;
  headingAs?: CollectionGridHeadingTag;
  description?: ReactNode;
  /** A real caller-rendered link or button. */
  action?: ReactNode;
  /** Rendered instead of the neutral empty message when there are no collections. */
  empty?: ReactNode;
  ratio?: CollectionGridRatio;
  /** Accessible name when the section has no visible heading. */
  label?: string;
}

const RATIO_CLASS: Record<CollectionGridRatio, string> = {
  square: "aspect-square",
  portrait: "aspect-[4/5]",
  wide: "aspect-[4/3]",
};

function isImage(media: CollectionGridMedia | undefined): media is CollectionGridImage {
  return (
    typeof media === "object" &&
    media !== null &&
    "src" in media &&
    typeof (media as { src?: unknown }).src === "string"
  );
}

export const CollectionGrid = forwardRef<HTMLElement, CollectionGridProps>(
  (
    {
      className,
      variant = "grid",
      collections,
      heading,
      headingAs = "h2",
      description,
      action,
      empty,
      ratio = "wide",
      label = "Collections",
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = heading !== undefined ? `${generatedId}-heading` : undefined;
    const Heading = headingAs;
    const ItemHeading =
      heading === undefined ? "h2" : headingAs === "h2" ? "h3" : headingAs === "h3" ? "h4" : "h5";
    const isEmpty = collections.length === 0;

    return (
      <section
        ref={ref}
        data-slot="collection-grid"
        data-variant={variant}
        data-state={isEmpty ? "empty" : "ready"}
        aria-labelledby={ariaLabelledBy ?? headingId}
        aria-label={ariaLabelledBy === undefined && headingId === undefined ? label : undefined}
        className={cn(
          collectionGridVariants({ variant }),
          "py-[var(--ui-collection-grid-spacing,var(--ui-section-space))]",
          className,
        )}
        {...props}
      >
        <Container max="wide">
          {heading !== undefined || description !== undefined || action !== undefined ? (
            <div
              data-slot="collection-grid-header"
              className="mb-[var(--ui-collection-grid-header-gap,2rem)] flex flex-wrap items-end justify-between gap-4"
            >
              <div className="min-w-0 max-w-[var(--ui-collection-grid-copy-width,44rem)]">
                {heading !== undefined
                  ? createElement(
                      Heading,
                      {
                        id: headingId,
                        "data-slot": "collection-grid-heading",
                        className:
                          "m-0 text-[length:var(--ui-collection-grid-heading-size,clamp(1.5rem,3vw,2.25rem))] font-semibold leading-tight tracking-[-0.02em] text-balance [overflow-wrap:anywhere]",
                      },
                      heading,
                    )
                  : null}
                {description !== undefined ? (
                  <p
                    data-slot="collection-grid-description"
                    className="m-0 mt-3 max-w-prose text-[var(--ui-font-size-md)] leading-relaxed text-[var(--ui-muted-foreground)] [overflow-wrap:anywhere]"
                  >
                    {description}
                  </p>
                ) : null}
              </div>
              {action !== undefined ? (
                <div data-slot="collection-grid-action" className="shrink-0">
                  {action}
                </div>
              ) : null}
            </div>
          ) : null}

          {isEmpty ? (
            <div data-slot="collection-grid-empty">
              {empty ?? (
                <p className="m-0 rounded-[var(--ui-radius-card)] border border-dashed border-[var(--ui-border)] px-5 py-8 text-center text-[var(--ui-muted-foreground)]">
                  No collections to show.
                </p>
              )}
            </div>
          ) : (
            <ul
              data-slot="collection-grid-list"
              aria-label={headingId === undefined && ariaLabelledBy === undefined ? label : undefined}
              className={cn(
                "m-0 min-w-0 list-none p-0",
                variant === "grid" &&
                  "grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--ui-collection-grid-column,15rem)),1fr))] gap-[var(--ui-collection-grid-gap,1.25rem)]",
                variant === "mosaic" &&
                  "grid grid-cols-1 gap-[var(--ui-collection-grid-gap,1.25rem)] sm:grid-cols-2 lg:grid-cols-4 [&>li:first-child]:sm:col-span-2 [&>li:first-child]:sm:row-span-2",
                variant === "rail" &&
                  "grid auto-cols-[minmax(min(82vw,var(--ui-collection-grid-rail-width,19rem)),1fr)] grid-flow-col gap-[var(--ui-collection-grid-gap,1rem)] overflow-x-auto overscroll-x-contain pb-3 [scrollbar-width:thin] [scroll-snap-type:x_mandatory] sm:auto-cols-[minmax(var(--ui-collection-grid-rail-width,19rem),1fr)]",
                variant === "minimal" &&
                  "grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--ui-collection-grid-column,13rem)),1fr))] gap-x-[var(--ui-collection-grid-gap,2rem)] gap-y-6",
              )}
            >
              {collections.map((collection, index) => {
                const countContent =
                  collection.count === undefined
                    ? undefined
                    : (collection.countLabel ??
                      `${collection.count} ${collection.count === 1 ? "item" : "items"}`);

                return (
                  <li
                    key={collection.id ?? index}
                    data-slot="collection-grid-item"
                    className={cn(
                      "min-w-0",
                      variant === "rail" && "snap-start",
                      variant === "mosaic" && "[&_a]:h-full",
                    )}
                  >
                    <a
                      href={collection.href}
                      data-slot="collection-grid-link"
                      className={cn(
                        "group flex min-w-0 flex-col rounded-[var(--ui-collection-grid-radius,var(--ui-radius-card))] text-inherit no-underline ui-focus-ring",
                        variant === "minimal"
                          ? "gap-2 py-1"
                          : "h-full gap-4 border border-[var(--ui-collection-grid-border,var(--ui-border))] bg-[var(--ui-collection-grid-background,var(--ui-card))] p-[var(--ui-collection-grid-card-padding,0.75rem)] text-[var(--ui-card-foreground)] transition-colors hover:border-[var(--ui-border-strong)]",
                        variant === "mosaic" &&
                          "relative min-h-[var(--ui-collection-grid-mosaic-height,20rem)] justify-end overflow-hidden",
                      )}
                    >
                      {collection.image !== undefined && collection.image !== null ? (
                        <div
                          data-slot="collection-grid-media"
                          className={cn(
                            "relative min-w-0 overflow-hidden rounded-[var(--ui-collection-grid-media-radius,var(--ui-radius-md))] bg-[var(--ui-muted)]",
                            variant === "mosaic"
                              ? "absolute inset-0 rounded-[var(--ui-collection-grid-radius,var(--ui-radius-card))]"
                              : RATIO_CLASS[ratio],
                            variant === "minimal" && "rounded-none",
                          )}
                        >
                          {isImage(collection.image) ? (
                            <Image
                              src={collection.image.src}
                              alt={collection.image.alt}
                              srcSet={collection.image.srcSet}
                              sizes={
                                collection.image.sizes ??
                                (variant === "rail"
                                  ? "(min-width: 640px) 19rem, 82vw"
                                  : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw")
                              }
                              width={collection.image.width ?? 1200}
                              height={collection.image.height ?? 900}
                              ratio="free"
                              radius="none"
                              fit="cover"
                              loading="lazy"
                              className="size-full"
                              frameClassName="size-full"
                              imgClassName="absolute inset-0 size-full transition-transform duration-[var(--ui-duration)] group-hover:scale-[1.03] motion-reduce:transform-none"
                            />
                          ) : (
                            <div className="size-full [&>img]:size-full [&>img]:object-cover [&>video]:size-full [&>video]:object-cover">
                              {collection.image}
                            </div>
                          )}
                        </div>
                      ) : null}

                      <div
                        data-slot="collection-grid-content"
                        className={cn(
                          "relative z-10 flex min-w-0 flex-1 flex-col gap-2",
                          variant === "mosaic" &&
                            "m-3 rounded-[var(--ui-radius-md)] bg-[var(--ui-collection-grid-mosaic-background,var(--ui-card))] p-4 text-[var(--ui-card-foreground)] shadow-[var(--ui-shadow-md)]",
                          variant === "minimal" && "flex-initial",
                        )}
                      >
                        {createElement(
                          ItemHeading,
                          {
                            "data-slot": "collection-grid-title",
                            className:
                              "m-0 text-[length:var(--ui-collection-grid-title-size,var(--ui-font-size-lg))] font-semibold leading-snug [overflow-wrap:anywhere]",
                          },
                          collection.title,
                        )}
                        {collection.description !== undefined ? (
                          <p
                            data-slot="collection-grid-item-description"
                            className="m-0 text-[var(--ui-font-size-sm)] leading-relaxed text-[var(--ui-muted-foreground)] [overflow-wrap:anywhere]"
                          >
                            {collection.description}
                          </p>
                        ) : null}
                        {countContent !== undefined ? (
                          <p
                            data-slot="collection-grid-count"
                            className="m-0 mt-auto text-[var(--ui-font-size-sm)] text-[var(--ui-muted-foreground)]"
                          >
                            {countContent}
                          </p>
                        ) : null}
                      </div>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Container>
      </section>
    );
  },
);
CollectionGrid.displayName = "CollectionGrid";

export { collectionGridVariants };
