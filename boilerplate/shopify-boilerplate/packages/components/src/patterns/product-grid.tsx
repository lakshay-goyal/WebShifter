import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Skeleton } from "../feedback";
import { cn } from "../lib/cn";

const productGridVariants = cva("min-w-0", {
  variants: {
    variant: {
      grid: "",
      rail: "",
    },
  },
  defaultVariants: { variant: "grid" },
});

export type ProductGridVariant = NonNullable<
  VariantProps<typeof productGridVariants>["variant"]
>;
export type ProductGridColumns = 2 | 3 | 4;

export interface ProductGridProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: ProductGridVariant;
  eyebrow?: ReactNode;
  heading?: ReactNode;
  description?: ReactNode;
  /** "View all" destination; omit when the grid is the whole result set. */
  action?: ReactNode;
  /** Composed product cards. The adapter owns catalogue data and availability. */
  items: readonly ReactNode[];
  columns?: ProductGridColumns;
  /** Reserves card geometry while the real result set is in flight. */
  loading?: boolean;
  loadingCount?: number;
  loadingLabel?: string;
  /** Caller-supplied error/recovery UI; the adapter owns request/retry behavior. */
  error?: ReactNode;
  /** Confirmed zero-result composition. Do not style it as an error. */
  empty?: ReactNode;
  /** Accessible label for the product list itself. */
  listLabel?: string;
}

const COLUMN_CLASS: Record<ProductGridColumns, string> = {
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

function ProductCardSkeleton() {
  return (
    <div data-slot="product-grid-skeleton" className="flex min-w-0 flex-col gap-3">
      <Skeleton variant="product" />
    </div>
  );
}

export const ProductGrid = forwardRef<HTMLElement, ProductGridProps>(
  (
    {
      className,
      variant = "grid",
      eyebrow,
      heading,
      description,
      action,
      items,
      columns = 4,
      loading = false,
      loadingCount = 4,
      loadingLabel = "Loading products",
      error,
      empty,
      listLabel = "Products",
      ...props
    },
    ref,
  ) => {
    const hasHeader =
      eyebrow !== undefined ||
      heading !== undefined ||
      description !== undefined ||
      action !== undefined;

    const body = loading ? (
      <div
        data-slot="product-grid"
        data-variant={variant}
        aria-busy="true"
        className={cn(
          "min-w-0 gap-4",
          variant === "rail"
            ? "grid auto-cols-[minmax(14rem,38%)] grid-flow-col overflow-x-auto pb-2 [scrollbar-width:thin] [scroll-snap-type:x_mandatory] max-md:auto-cols-[minmax(12rem,72%)]"
            : cn("grid", COLUMN_CLASS[columns]),
        )}
      >
        <span role="status" className="sr-only">
          {loadingLabel}
        </span>
        {Array.from({ length: Number.isFinite(loadingCount) ? Math.max(1, Math.min(12, Math.floor(loadingCount))) : 4 }, (_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    ) : error !== undefined && error !== null ? (
      <div data-slot="product-grid-error">{error}</div>
    ) : items.length === 0 && empty !== undefined ? (
      empty
    ) : items.length > 0 ? (
      <div
        data-slot="product-grid"
        data-variant={variant}
        role="list"
        aria-label={listLabel}
        className={cn(
          "min-w-0 gap-4",
          variant === "rail"
            ? "grid auto-cols-[minmax(14rem,38%)] grid-flow-col overflow-x-auto pb-2 [scrollbar-width:thin] [scroll-snap-type:x_mandatory] max-md:auto-cols-[minmax(12rem,72%)] [&>*]:snap-start"
            : cn("grid", COLUMN_CLASS[columns]),
        )}
      >
        {items.map((item, index) => (
          <div key={index} role="listitem" className="min-w-0">
            {item}
          </div>
        ))}
      </div>
    ) : null;

    return (
      <section
        ref={ref}
        data-slot="product-grid-section"
        data-state={loading ? "loading" : error !== undefined && error !== null ? "error" : items.length === 0 ? "empty" : "ready"}
        data-variant={variant}
        className={cn(productGridVariants({ variant }), "grid gap-6", className)}
        {...props}
      >
        {hasHeader ? (
          <div
            data-slot="product-grid-head"
            className="flex flex-wrap items-end justify-between gap-4"
          >
            <div data-slot="product-grid-copy" className="grid min-w-0 gap-2">
              {eyebrow !== undefined ? (
                <p
                  data-slot="product-grid-eyebrow"
                  className="m-0 text-[var(--ui-font-size-sm)] uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]"
                >
                  {eyebrow}
                </p>
              ) : null}
              {heading !== undefined ? (
                <h2
                  data-slot="product-grid-title"
                  className="m-0 text-[clamp(1.5rem,2.6vw,1.75rem)] font-semibold leading-[1.15] tracking-[-0.01em]"
                >
                  {heading}
                </h2>
              ) : null}
              {description !== undefined ? (
                <p
                  data-slot="product-grid-description"
                  className="m-0 max-w-[42rem] text-[var(--ui-muted-foreground)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
            {action !== undefined ? (
              <div data-slot="product-grid-action" className="shrink-0">
                {action}
              </div>
            ) : null}
          </div>
        ) : null}
        {body}
      </section>
    );
  },
);
ProductGrid.displayName = "ProductGrid";

export { productGridVariants };
