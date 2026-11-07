import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Link } from "../actions";
import { Card } from "../content";
import { Cluster, Grid, Section } from "../layouts";
import { cn } from "../lib/cn";

const featureGridVariants = cva("min-w-0", {
  variants: {
    variant: {
      cards: "",
      minimal: "",
      bordered: "",
      "icon-left": "",
    },
  },
  defaultVariants: { variant: "cards" },
});

export type FeatureGridVariant = NonNullable<
  VariantProps<typeof featureGridVariants>["variant"]
>;
export type FeatureGridColumns = 2 | 3 | 4;

export interface FeatureGridItem {
  /** Decorative icon; the title carries the meaning. */
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  href?: string;
  /** When omitted, the title becomes the link instead of inventing a label. */
  actionLabel?: ReactNode;
  external?: boolean;
}

export interface FeatureGridProps
  extends Omit<HTMLAttributes<HTMLElement>, "title" | "color"> {
  variant?: FeatureGridVariant;
  eyebrow?: ReactNode;
  heading?: ReactNode;
  description?: ReactNode;
  features: readonly FeatureGridItem[];
  columns?: FeatureGridColumns;
  action?: ReactNode;
}

const CARD_VARIANT: Record<
  Exclude<FeatureGridVariant, "minimal">,
  "raised" | "bordered"
> = {
  cards: "raised",
  bordered: "bordered",
  "icon-left": "bordered",
};

export const FeatureGrid = forwardRef<HTMLElement, FeatureGridProps>(
  (
    {
      className,
      variant = "cards",
      eyebrow,
      heading,
      description,
      features,
      columns = 3,
      action,
      ...props
    },
    ref,
  ) => {
    const renderItem = (feature: FeatureGridItem, index: number) => {
      const titleContent =
        feature.href !== undefined && feature.actionLabel === undefined ? (
          <Link
            href={feature.href}
            variant="navigation"
            external={feature.external}
            className="text-inherit"
          >
            {feature.title}
          </Link>
        ) : (
          feature.title
        );

      const icon =
        feature.icon !== undefined ? (
          <span
            aria-hidden="true"
            data-slot="feature-grid-icon"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--ui-radius-md)] bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)] [&_svg]:size-5"
          >
            {feature.icon}
          </span>
        ) : null;

      const body = (
        <div
          className={cn(
            "flex min-w-0 flex-col gap-2",
            variant === "icon-left" && "flex-1",
          )}
        >
          <h3
            data-slot="feature-grid-item-title"
            className="m-0 text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-foreground)]"
          >
            {titleContent}
          </h3>
          {feature.description !== undefined ? (
            <p
              data-slot="feature-grid-item-description"
              className="m-0 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
            >
              {feature.description}
            </p>
          ) : null}
          {feature.href !== undefined && feature.actionLabel !== undefined ? (
            <Link
              href={feature.href}
              variant="cta"
              external={feature.external}
              className="mt-1 inline-flex min-h-9 w-fit items-center text-sm"
            >
              {feature.actionLabel}
            </Link>
          ) : null}
        </div>
      );

      if (variant === "minimal") {
        return (
          <div
            key={`${index}-${typeof feature.title === "string" ? feature.title : ""}`}
            data-slot="feature-grid-item"
            data-variant={variant}
            className="flex min-w-0 flex-col gap-3"
          >
            {icon}
            {body}
          </div>
        );
      }

      return (
        <Card
          key={`${index}-${typeof feature.title === "string" ? feature.title : ""}`}
          data-slot="feature-grid-item"
          data-variant={variant}
          variant={CARD_VARIANT[variant]}
          padding="lg"
          className={cn(
            "h-full min-w-0",
            variant === "icon-left"
              ? "flex flex-col gap-4 sm:flex-row sm:items-start"
              : "flex flex-col gap-4",
          )}
        >
          {icon}
          {body}
        </Card>
      );
    };

    const hasHeader =
      eyebrow !== undefined ||
      heading !== undefined ||
      description !== undefined;

    return (
      <Section
        ref={ref}
        data-slot="feature-grid"
        data-variant={variant}
        container="wide"
        spacing="lg"
        className={cn(featureGridVariants({ variant }), className)}
        {...props}
      >
        <div className="flex flex-col gap-8">
          {hasHeader ? (
            <div
              data-slot="feature-grid-header"
              className="flex max-w-2xl flex-col gap-3"
            >
              {eyebrow !== undefined ? (
                <p
                  data-slot="feature-grid-eyebrow"
                  className="m-0 text-[var(--ui-font-size-xs)] font-semibold uppercase tracking-[0.16em] text-[var(--ui-muted-foreground)]"
                >
                  {eyebrow}
                </p>
              ) : null}
              {heading !== undefined ? (
                <h2
                  data-slot="feature-grid-heading"
                  className="m-0 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-tight tracking-[-0.02em] text-balance"
                >
                  {heading}
                </h2>
              ) : null}
              {description !== undefined ? (
                <p
                  data-slot="feature-grid-description"
                  className="m-0 text-base leading-relaxed text-[var(--ui-muted-foreground)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
          ) : null}

          {features.length > 0 ? (
            <Grid columns={columns} gap="lg">
              {features.map(renderItem)}
            </Grid>
          ) : null}

          {action !== undefined ? (
            <Cluster data-slot="feature-grid-action" justify="center" gap="sm">
              {action}
            </Cluster>
          ) : null}
        </div>
      </Section>
    );
  },
);
FeatureGrid.displayName = "FeatureGrid";

export { featureGridVariants };
