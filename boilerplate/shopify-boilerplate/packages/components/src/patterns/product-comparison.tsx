import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import {
  Card,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../content";
import { cn } from "../lib/cn";

const productComparisonVariants = cva(
  "min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        table: "",
        cards: "",
      },
    },
    defaultVariants: { variant: "table" },
  },
);

export type ProductComparisonVariant = NonNullable<
  VariantProps<typeof productComparisonVariants>["variant"]
>;

export interface ProductComparisonProduct {
  /** Stable, unique key used to align feature values with this product. */
  id: string;
  name: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Caller-rendered image or other product media. */
  media?: ReactNode;
  /** A localized Price or other factual price presentation. */
  price?: ReactNode;
  badge?: ReactNode;
  /** A real navigation/action slot, such as a product link. */
  action?: ReactNode;
}

/** Exactly two to four products keep every comparison readable and typed. */
export type ProductComparisonProducts = readonly ProductComparisonProduct[] & {
  readonly 0: ProductComparisonProduct;
  readonly 1: ProductComparisonProduct;
  readonly length: 2 | 3 | 4;
};

export interface ProductComparisonEmptyValue {
  state: "unknown" | "not-applicable";
  /** Optional replacement for the neutral translated default. */
  label?: ReactNode;
}

/**
 * Booleans receive accessible yes/no text. Null or undefined means unknown;
 * arbitrary ReactNodes are rendered verbatim for custom presentations.
 */
export type ProductComparisonValue = ReactNode | ProductComparisonEmptyValue;

export interface ProductComparisonFeature {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  /** Values are keyed by product id; omitted keys are explicitly shown as unknown. */
  values: Readonly<Record<string, ProductComparisonValue | undefined>>;
}

export interface ProductComparisonProps
  extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  variant?: ProductComparisonVariant;
  heading?: ReactNode;
  description?: ReactNode;
  products: ProductComparisonProducts;
  features: readonly ProductComparisonFeature[];
  featureColumnLabel?: ReactNode;
  tableCaption?: ReactNode;
  tableLabel?: string;
  unknownLabel?: ReactNode;
  notApplicableLabel?: ReactNode;
  yesLabel?: ReactNode;
  noLabel?: ReactNode;
  footnote?: ReactNode;
}

interface ValueLabels {
  unknown: ReactNode;
  notApplicable: ReactNode;
  yes: ReactNode;
  no: ReactNode;
}

function isEmptyValue(
  value: ProductComparisonValue | undefined,
): value is ProductComparisonEmptyValue {
  if (typeof value !== "object" || value === null) return false;
  const state = (value as { state?: unknown }).state;
  return state === "unknown" || state === "not-applicable";
}

function ComparisonValue({
  value,
  labels,
}: {
  value: ProductComparisonValue | undefined;
  labels: ValueLabels;
}) {
  if (typeof value === "boolean") {
    return (
      <span
        data-slot="product-comparison-value"
        data-state={value ? "yes" : "no"}
        className="inline-flex items-center gap-2"
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-6 items-center justify-center rounded-[var(--ui-radius-full)] text-sm font-semibold",
            value
              ? "bg-[var(--ui-success-subtle)] text-[var(--ui-success)]"
              : "bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
          )}
        >
          {value ? "✓" : "—"}
        </span>
        <span className="sr-only">{value ? labels.yes : labels.no}</span>
      </span>
    );
  }

  const state = isEmptyValue(value)
    ? value.state
    : value === null || value === undefined
      ? "unknown"
      : "provided";

  if (state !== "provided") {
    const label = isEmptyValue(value) && value.label !== undefined
      ? value.label
      : state === "not-applicable"
        ? labels.notApplicable
        : labels.unknown;

    return (
      <span
        data-slot="product-comparison-value"
        data-state={state}
        className="text-sm italic text-[var(--ui-muted-foreground)]"
      >
        {label}
      </span>
    );
  }

  return (
    <span
      data-slot="product-comparison-value"
      data-state="provided"
      className="block min-w-0 [overflow-wrap:anywhere]"
    >
      {!isEmptyValue(value) ? value : null}
    </span>
  );
}

function ProductIdentity({
  product,
  nameHeading = false,
}: {
  product: ProductComparisonProduct;
  nameHeading?: boolean;
}) {
  const Name = nameHeading ? "h3" : "span";

  return (
    <div data-slot="product-comparison-product-identity" className="grid min-w-0 gap-3">
      {product.media !== undefined && product.media !== null ? (
        <div
          data-slot="product-comparison-product-media"
          className="max-w-[var(--ui-product-comparison-media-width,12rem)] min-w-0 overflow-hidden rounded-[var(--ui-product-comparison-media-radius,var(--ui-radius-card))] bg-[var(--ui-muted)] [&_img]:max-w-full"
        >
          {product.media}
        </div>
      ) : null}
      <div className="grid min-w-0 gap-2">
        {product.eyebrow !== undefined && product.eyebrow !== null ? (
          <div className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]">
            {product.eyebrow}
          </div>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Name className="m-0 text-[var(--ui-font-size-md)] font-semibold leading-tight text-[var(--ui-foreground)]">
            {product.name}
          </Name>
          {product.badge !== undefined && product.badge !== null ? (
            <div data-slot="product-comparison-product-badge">{product.badge}</div>
          ) : null}
        </div>
        {product.description !== undefined && product.description !== null ? (
          <div className="text-sm font-normal leading-relaxed text-[var(--ui-muted-foreground)]">
            {product.description}
          </div>
        ) : null}
        {product.price !== undefined && product.price !== null ? (
          <div data-slot="product-comparison-product-price" className="font-normal">
            {product.price}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const ProductComparison = forwardRef<HTMLElement, ProductComparisonProps>(
  (
    {
      className,
      variant = "table",
      heading,
      description,
      products,
      features,
      featureColumnLabel = "Feature",
      tableCaption,
      tableLabel = "Product comparison",
      unknownLabel = "Unknown",
      notApplicableLabel = "Not applicable",
      yesLabel = "Yes",
      noLabel = "No",
      footnote,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = `${generatedId}-heading`;
    const labels: ValueLabels = {
      unknown: unknownLabel,
      notApplicable: notApplicableLabel,
      yes: yesLabel,
      no: noLabel,
    };

    const renderCards = (narrowFallback = false) => (
      <ol
        data-slot="product-comparison-cards"
        className={cn(
          "m-0 grid min-w-0 list-none gap-[var(--ui-product-comparison-card-gap,1rem)] p-0 sm:grid-cols-2",
          narrowFallback && "md:hidden",
        )}
      >
        {products.map((product) => (
          <li key={product.id} className="min-w-0">
            <Card
              data-slot="product-comparison-card"
              data-product-id={product.id}
              variant="bordered"
              padding="lg"
              className="flex h-full min-w-0 flex-col gap-5 rounded-[var(--ui-product-comparison-card-radius,var(--ui-radius-card))]"
            >
              <ProductIdentity product={product} nameHeading />

              {features.length > 0 ? (
                <dl
                  data-slot="product-comparison-card-features"
                  className="m-0 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]"
                >
                  {features.map((feature) => (
                    <div key={feature.id} className="grid gap-2 py-3">
                      <dt className="min-w-0">
                        <span className="block text-sm font-medium text-[var(--ui-foreground)]">
                          {feature.label}
                        </span>
                        {feature.description !== undefined && feature.description !== null ? (
                          <span className="mt-1 block text-xs leading-relaxed text-[var(--ui-muted-foreground)]">
                            {feature.description}
                          </span>
                        ) : null}
                      </dt>
                      <dd className="m-0 min-w-0 text-sm text-[var(--ui-foreground)]">
                        <ComparisonValue value={feature.values[product.id]} labels={labels} />
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {product.action !== undefined && product.action !== null ? (
                <div data-slot="product-comparison-product-action" className="mt-auto">
                  {product.action}
                </div>
              ) : null}
            </Card>
          </li>
        ))}
      </ol>
    );

    const renderTable = () => (
      <div data-slot="product-comparison-table-layout" className="hidden min-w-0 md:block">
        <Table
          data-slot="product-comparison-table"
          variant="standard"
          label={tableLabel}
          className="min-w-[var(--ui-product-comparison-table-min,48rem)]"
        >
          <TableCaption>
            {tableCaption ?? (typeof heading === "string" ? heading : "Product comparison")}
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead
                id={`${generatedId}-feature-column`}
                scope="col"
                className="w-[var(--ui-product-comparison-feature-width,28%)] min-w-40 align-top"
              >
                {featureColumnLabel}
              </TableHead>
              {products.map((product, index) => (
                <TableHead
                  key={product.id}
                  id={`${generatedId}-product-${index}`}
                  scope="col"
                  data-product-id={product.id}
                  className="min-w-[var(--ui-product-comparison-product-width,13rem)] align-top"
                >
                  <ProductIdentity product={product} />
                  {product.action !== undefined && product.action !== null ? (
                    <div
                      data-slot="product-comparison-product-action"
                      className="mt-4 font-normal"
                    >
                      {product.action}
                    </div>
                  ) : null}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {features.map((feature, featureIndex) => {
              const rowHeadingId = `${generatedId}-feature-${featureIndex}`;
              return (
                <TableRow key={feature.id} data-feature-id={feature.id}>
                  <TableHead id={rowHeadingId} scope="row" className="align-top">
                    <span className="block font-medium">{feature.label}</span>
                    {feature.description !== undefined && feature.description !== null ? (
                      <span className="mt-1 block text-xs font-normal leading-relaxed text-[var(--ui-muted-foreground)]">
                        {feature.description}
                      </span>
                    ) : null}
                  </TableHead>
                  {products.map((product, productIndex) => (
                    <TableCell
                      key={product.id}
                      headers={`${rowHeadingId} ${generatedId}-product-${productIndex}`}
                      data-product-id={product.id}
                      className="align-top"
                    >
                      <ComparisonValue value={feature.values[product.id]} labels={labels} />
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );

    return (
      <section
        ref={ref}
        data-slot="product-comparison"
        data-variant={variant}
        aria-label={heading === undefined ? ariaLabel ?? "Product comparison" : ariaLabel}
        aria-labelledby={heading !== undefined ? ariaLabelledBy ?? headingId : ariaLabelledBy}
        className={cn(productComparisonVariants({ variant }), className)}
        {...props}
      >
        {heading !== undefined || description !== undefined ? (
          <header
            data-slot="product-comparison-header"
            className="mb-[var(--ui-product-comparison-header-space,1.75rem)] grid min-w-0 gap-2"
          >
            {heading !== undefined ? (
              <h2
                id={headingId}
                className="m-0 text-[length:var(--ui-product-comparison-heading-size,var(--ui-font-size-xl))] font-semibold leading-tight"
              >
                {heading}
              </h2>
            ) : null}
            {description !== undefined && description !== null ? (
              <div className="max-w-[var(--ui-product-comparison-description-width,65ch)] text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
                {description}
              </div>
            ) : null}
          </header>
        ) : null}

        {variant === "table" ? (
          <>
            {renderTable()}
            {renderCards(true)}
          </>
        ) : (
          renderCards()
        )}

        {footnote !== undefined && footnote !== null ? (
          <div
            data-slot="product-comparison-footnote"
            className="mt-4 max-w-[65ch] text-xs leading-relaxed text-[var(--ui-muted-foreground)]"
          >
            {footnote}
          </div>
        ) : null}
      </section>
    );
  },
);
ProductComparison.displayName = "ProductComparison";

export { productComparisonVariants };
