import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Minus } from "../icons";
import { cn } from "../lib/cn";

const statVariants = cva(
  "relative flex min-w-0 flex-col gap-1.5 rounded-[var(--ui-radius-card)] text-[var(--ui-card-foreground)]",
  {
    variants: {
      variant: {
        standard: "border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
        soft: "border border-transparent bg-[var(--ui-muted)] p-4",
        inline: "flex-row flex-wrap items-baseline gap-2 p-0",
        compact: "border border-[var(--ui-border)] bg-[var(--ui-card)] p-3",
      },
      state: {
        current: "",
        stale: "border-[var(--ui-warning)]",
        loading: "cursor-progress",
        unavailable: "",
      },
    },
    defaultVariants: { variant: "standard", state: "current" },
  },
);

const statValueVariants = cva(
  "font-semibold leading-none tracking-tight text-[var(--ui-foreground)] tabular-nums",
  {
    variants: {
      variant: {
        standard: "text-3xl",
        inline: "text-[var(--ui-font-size-lg)]",
        compact: "text-xl",
      },
      state: {
        current: "",
        stale: "",
        loading: "ui-pulse text-[var(--ui-muted-foreground)]",
        unavailable:
          "text-[var(--ui-font-size-lg)] font-medium text-[var(--ui-muted-foreground)]",
      },
    },
    defaultVariants: { variant: "standard", state: "current" },
  },
);

const statTrendVariants = cva("inline-flex items-center gap-1 text-[var(--ui-font-size-xs)] font-medium", {
  variants: {
    trend: {
      up: "text-[var(--ui-success)]",
      down: "text-[var(--ui-danger)]",
      flat: "text-[var(--ui-muted-foreground)]",
    },
  },
  defaultVariants: { trend: "flat" },
});

export interface StatProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof statVariants> {
  label: ReactNode;
  value: ReactNode;
  /** Text that states the movement, for example "8.2% vs last week". */
  change?: ReactNode;
  /** Period, timezone or freshness context. */
  comparison?: ReactNode;
  trend?: "up" | "down" | "flat";
  tone?: "sale" | "success";
  busy?: boolean;
  icon?: ReactNode;
}

export const Stat = forwardRef<HTMLDivElement, StatProps>(
  (
    {
      className,
      variant,
      state,
      label,
      value,
      change,
      comparison,
      trend,
      tone,
      busy,
      icon,
      ...props
    },
    ref,
  ) => {
    const resolvedState = state ?? "current";
    const resolvedVariant = variant ?? "standard";
    const valueVariant = resolvedVariant === "soft" ? "standard" : resolvedVariant;
    const isLoading = resolvedState === "loading";
    const displayValue = isLoading ? "—" : value;

    const TrendIcon =
      trend === "up" ? ChevronUp : trend === "down" ? ChevronDown : Minus;

    return (
      <div
        ref={ref}
        data-slot="stat"
        data-variant={variant ?? "standard"}
        data-state={resolvedState}
        data-trend={trend}
        data-tone={tone}
        aria-busy={busy || isLoading || undefined}
        className={cn(statVariants({ variant, state }), className)}
        {...props}
      >
        <div
          className={cn(
            "flex min-w-0 flex-col gap-1",
            variant === "inline" && "contents",
          )}
        >
          <div
            data-slot="stat-label"
            className={cn(
              "text-[var(--ui-font-size-xs)] font-medium text-[var(--ui-muted-foreground)]",
              resolvedVariant === "inline" && "text-[var(--ui-font-size-sm)]",
            )}
          >
            {label}
          </div>
          <div
            data-slot="stat-value"
            data-state={resolvedState}
            className={cn(
              statValueVariants({ variant: valueVariant, state }),
              tone === "sale" && "text-[var(--ui-sale)]",
              tone === "success" && "text-[var(--ui-success)]",
            )}
          >
            {displayValue}
          </div>
          {icon ? (
            <span
              aria-hidden="true"
              data-slot="stat-icon"
              className={cn(
                "text-[var(--ui-muted-foreground)] [&_svg]:size-5",
                variant === "inline" && "text-[var(--ui-muted-foreground)]",
              )}
            >
              {icon}
            </span>
          ) : null}
        </div>

        {trend || change ? (
          <div
            data-slot="stat-trend"
            data-trend={trend ?? "flat"}
            className={statTrendVariants({ trend })}
          >
            {trend ? <TrendIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
            {change ? <span>{change}</span> : null}
          </div>
        ) : null}

        {comparison ? (
          <div
            data-slot="stat-note"
            className={cn(
              "text-[var(--ui-font-size-xs)] text-[var(--ui-muted-foreground)]",
              resolvedState === "stale" && "text-[var(--ui-warning)]",
            )}
          >
            {comparison}
          </div>
        ) : null}
      </div>
    );
  },
);
Stat.displayName = "Stat";

export { statVariants, statValueVariants, statTrendVariants };
