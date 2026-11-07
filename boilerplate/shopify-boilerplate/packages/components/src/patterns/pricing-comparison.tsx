import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Button, ButtonGroup } from "../actions";
import {
  Badge,
  Card,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../content";
import { Price } from "../commerce";
import { Grid, Section } from "../layouts";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const pricingComparisonVariants = cva("min-w-0", {
  variants: {
    variant: {
      cards: "",
      table: "",
      compact: "",
    },
  },
  defaultVariants: { variant: "cards" },
});

export type PricingComparisonVariant = NonNullable<
  VariantProps<typeof pricingComparisonVariants>["variant"]
>;
export type PricingBilling = "monthly" | "yearly";

export interface PricingPlanFeature {
  label: string;
  /** Omitted means included; `false` explicitly excludes the capability. */
  included?: boolean;
  note?: string;
}

export interface PricingPlan {
  /** Passed through to `data-plan-id` for real checkout/enquiry routing. */
  id?: string;
  name: string;
  description?: ReactNode;
  /** Supplied amount or a non-numeric label such as "Custom". */
  price: number | string;
  /** ISO 4217 code for numeric prices. */
  currency?: string;
  /** Display period supplied by the caller, e.g. "per month". */
  period?: string;
  badge?: ReactNode;
  featured?: boolean;
  features: readonly PricingPlanFeature[];
  /** A real `Button` or `Link`; the pattern never invents a checkout. */
  action: ReactNode;
}

export interface PricingBillingLabels {
  monthly: string;
  yearly: string;
}

export interface PricingComparisonProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: PricingComparisonVariant;
  heading?: ReactNode;
  description?: ReactNode;
  plans: readonly PricingPlan[];
  /** Controlled billing period. */
  billing?: PricingBilling;
  /** Initial period when uncontrolled. Defaults to `monthly`. */
  defaultBilling?: PricingBilling;
  onBillingChange?: (billing: PricingBilling) => void;
  billingLabel?: string;
  billingLabels?: Partial<PricingBillingLabels>;
  /** Neutral badge label used when a featured plan supplies no badge. */
  featuredLabel?: ReactNode;
  footnote?: ReactNode;
  tableCaption?: string;
  tableLabel?: string;
  featureColumnLabel?: string;
}

function PlanPrice({ plan }: { plan: PricingPlan }) {
  const price = plan.price;

  return (
    <div
      data-slot="pricing-plan-price"
      className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
    >
      {typeof price === "number" ? (
        <Price amount={price} currency={plan.currency} variant="hero" />
      ) : (
        <span className="text-[var(--ui-font-size-xl)] font-bold tabular-nums text-[var(--ui-foreground)]">
          {price}
        </span>
      )}
      {plan.period !== undefined ? (
        <span className="text-sm text-[var(--ui-muted-foreground)]">
          {plan.period}
        </span>
      ) : null}
    </div>
  );
}

function PlanBadge({
  plan,
  featuredLabel,
}: {
  plan: PricingPlan;
  featuredLabel: ReactNode;
}) {
  const label = plan.badge ?? (plan.featured ? featuredLabel : undefined);
  if (label === undefined || label === null) return null;

  return (
    <Badge
      data-slot="pricing-plan-badge"
      variant="solid"
      tone="neutral"
      size="sm"
      className={cn(
        plan.badge === undefined &&
          "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]",
      )}
    >
      {label}
    </Badge>
  );
}

function PricingFeatureList({
  features,
  compact = false,
}: {
  features: readonly PricingPlanFeature[];
  compact?: boolean;
}) {
  return (
    <ul
      data-slot="pricing-feature-list"
      className={cn(
        "m-0 flex list-none flex-col gap-2.5 p-0",
        compact && "sm:grid sm:grid-cols-2 sm:gap-x-6",
      )}
    >
      {features.map((feature, index) => {
        const included = feature.included !== false;

        return (
          <li
            key={`${feature.label}-${index}`}
            data-slot="pricing-feature"
            data-included={included ? "true" : "false"}
            className="flex min-w-0 items-start gap-2 text-sm leading-relaxed"
          >
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--ui-radius-full)] text-xs font-semibold",
                included
                  ? "bg-[var(--ui-success-subtle)] text-[var(--ui-success)]"
                  : "bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
              )}
            >
              {included ? "✓" : "–"}
            </span>
            <span className="min-w-0">
              <span className="sr-only">
                {included ? "Included: " : "Not included: "}
              </span>
              <span
                className={cn(
                  "[overflow-wrap:anywhere]",
                  !included &&
                    "text-[var(--ui-muted-foreground)] line-through decoration-[var(--ui-muted-foreground)]",
                )}
              >
                {feature.label}
              </span>
              {feature.note !== undefined ? (
                <span className="ml-1 text-xs text-[var(--ui-muted-foreground)]">
                  ({feature.note})
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function PricingFeatureCell({ feature }: { feature: PricingPlanFeature }) {
  const included = feature.included !== false;

  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--ui-radius-full)] text-xs font-semibold",
            included
              ? "bg-[var(--ui-success-subtle)] text-[var(--ui-success)]"
              : "bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
          )}
        >
          {included ? "✓" : "–"}
        </span>
        <span className="sr-only">
          {included ? "Included" : "Not included"}
        </span>
      </span>
      {feature.note !== undefined ? (
        <span className="text-xs text-[var(--ui-muted-foreground)]">
          {feature.note}
        </span>
      ) : null}
    </span>
  );
}

function MissingFeatureCell() {
  return (
    <span className="flex items-center gap-2 text-[var(--ui-muted-foreground)]">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Not listed</span>
    </span>
  );
}

export const PricingComparison = forwardRef<HTMLElement, PricingComparisonProps>(
  (
    {
      className,
      variant = "cards",
      heading,
      description,
      plans,
      billing,
      defaultBilling,
      onBillingChange,
      billingLabel = "Billing period",
      billingLabels,
      featuredLabel = "Featured",
      footnote,
      tableCaption,
      tableLabel = "Pricing comparison",
      featureColumnLabel = "Feature",
      ...props
    },
    ref,
  ) => {
    const [resolvedBilling, setBilling] = useControllableState<PricingBilling>({
      prop: billing,
      defaultProp: defaultBilling ?? "monthly",
      onChange: onBillingChange,
    });

    const labels: PricingBillingLabels = {
      monthly: billingLabels?.monthly ?? "Monthly",
      yearly: billingLabels?.yearly ?? "Yearly",
    };

    const billingToggle = (
      <div data-slot="pricing-billing" className="flex flex-wrap items-center gap-3">
        <ButtonGroup attached aria-label={billingLabel}>
          <Button
            variant={resolvedBilling === "monthly" ? "primary" : "outline"}
            size="sm"
            aria-pressed={resolvedBilling === "monthly"}
            onClick={() => setBilling("monthly")}
          >
            {labels.monthly}
          </Button>
          <Button
            variant={resolvedBilling === "yearly" ? "primary" : "outline"}
            size="sm"
            aria-pressed={resolvedBilling === "yearly"}
            onClick={() => setBilling("yearly")}
          >
            {labels.yearly}
          </Button>
        </ButtonGroup>
      </div>
    );

    const renderCards = () => (
      <Grid columns="auto" minColumn="17rem" gap="lg">
        {plans.map((plan, index) => {
          const featured = plan.featured === true;

          return (
            <Card
              key={plan.id ?? `${plan.name}-${index}`}
              data-slot="pricing-plan"
              data-plan-id={plan.id}
              data-featured={featured ? "true" : undefined}
              variant="bordered"
              padding="lg"
              className={cn(
                "flex h-full min-w-0 flex-col gap-6",
                featured &&
                  "border-2 border-[var(--ui-primary)] shadow-[var(--ui-shadow-md)]",
              )}
            >
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-foreground)]">
                    {plan.name}
                  </h3>
                  <PlanBadge plan={plan} featuredLabel={featuredLabel} />
                </div>
                {plan.description !== undefined ? (
                  <p className="m-0 text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
                    {plan.description}
                  </p>
                ) : null}
              </div>

              <PlanPrice plan={plan} />
              <PricingFeatureList features={plan.features} />

              <div
                data-slot="pricing-plan-action"
                className="mt-auto flex flex-col gap-2 pt-2"
              >
                {plan.action}
              </div>
            </Card>
          );
        })}
      </Grid>
    );

    const renderCompact = () => (
      <div className="flex flex-col gap-4">
        {plans.map((plan, index) => {
          const featured = plan.featured === true;

          return (
            <Card
              key={plan.id ?? `${plan.name}-${index}`}
              data-slot="pricing-plan"
              data-plan-id={plan.id}
              data-featured={featured ? "true" : undefined}
              variant="bordered"
              padding="md"
              className={cn(
                "flex min-w-0 flex-col gap-5 md:flex-row md:items-center md:justify-between",
                featured && "border-2 border-[var(--ui-primary)]",
              )}
            >
              <div className="flex min-w-0 flex-col gap-1.5 md:w-56 md:shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-foreground)]">
                    {plan.name}
                  </h3>
                  <PlanBadge plan={plan} featuredLabel={featuredLabel} />
                </div>
                {plan.description !== undefined ? (
                  <p className="m-0 text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
                    {plan.description}
                  </p>
                ) : null}
                <PlanPrice plan={plan} />
              </div>

              <div className="min-w-0 md:flex-1">
                <PricingFeatureList features={plan.features} compact />
              </div>

              <div
                data-slot="pricing-plan-action"
                className="flex shrink-0 flex-col gap-2"
              >
                {plan.action}
              </div>
            </Card>
          );
        })}
      </div>
    );

    const renderTable = () => {
      const featureLabels: string[] = [];

      for (const plan of plans) {
        for (const feature of plan.features) {
          if (!featureLabels.includes(feature.label)) {
            featureLabels.push(feature.label);
          }
        }
      }

      return (
        <Table variant="standard" label={tableLabel}>
          <TableCaption>
            {tableCaption ??
              (typeof heading === "string" ? heading : "Plan comparison")}
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="whitespace-nowrap">
                {featureColumnLabel}
              </TableHead>
              {plans.map((plan, index) => {
                const featured = plan.featured === true;

                return (
                  <TableHead
                    key={plan.id ?? `${plan.name}-${index}`}
                    scope="col"
                    data-featured={featured ? "true" : undefined}
                    className={cn(
                      "min-w-48 align-top",
                      featured &&
                        "border-x-2 border-[var(--ui-primary)] bg-[var(--ui-accent)]",
                    )}
                  >
                    <div className="flex flex-col gap-2">
                      <span className="text-base font-semibold leading-tight text-[var(--ui-foreground)]">
                        {plan.name}
                      </span>
                      <PlanBadge plan={plan} featuredLabel={featuredLabel} />
                      <PlanPrice plan={plan} />
                      <div className="pt-1">{plan.action}</div>
                    </div>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {featureLabels.map((label) => (
              <TableRow key={label}>
                <TableHead
                  scope="row"
                  className="whitespace-normal align-top font-medium"
                >
                  {label}
                </TableHead>
                {plans.map((plan, index) => {
                  const feature = plan.features.find(
                    (candidate) => candidate.label === label,
                  );
                  const featured = plan.featured === true;

                  return (
                    <TableCell
                      key={plan.id ?? `${plan.name}-${index}`}
                      data-featured={featured ? "true" : undefined}
                      className={cn(
                        "align-top",
                        featured &&
                          "border-x-2 border-[var(--ui-primary)] bg-[color-mix(in_oklab,var(--ui-accent)_55%,transparent)]",
                      )}
                    >
                      {feature !== undefined ? (
                        <PricingFeatureCell feature={feature} />
                      ) : (
                        <MissingFeatureCell />
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      );
    };

    return (
      <Section
        ref={ref}
        data-slot="pricing-comparison"
        data-variant={variant}
        container="wide"
        spacing="lg"
        heading={heading}
        description={description}
        className={cn(pricingComparisonVariants({ variant }), className)}
        {...props}
      >
        <div className="flex flex-col gap-8">
          {billingToggle}
          {variant === "table"
            ? renderTable()
            : variant === "compact"
              ? renderCompact()
              : renderCards()}
          {footnote !== undefined ? (
            <p
              data-slot="pricing-footnote"
              className="m-0 max-w-3xl text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
            >
              {footnote}
            </p>
          ) : null}
        </div>
      </Section>
    );
  },
);
PricingComparison.displayName = "PricingComparison";

export { pricingComparisonVariants };
