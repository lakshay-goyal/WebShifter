import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, useId, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const progressTrackVariants = cva(
  "relative w-full overflow-hidden rounded-[var(--ui-radius-full)] bg-[var(--ui-muted)]",
  {
    variants: {
      variant: {
        standard: "h-3",
        slim: "h-1",
        strong: "h-5",
      },
    },
    defaultVariants: { variant: "standard" },
  },
);

const progressIndicatorVariants = cva(
  "h-full rounded-[var(--ui-radius-full)] transition-[width] duration-[var(--ui-duration)]",
  {
    variants: {
      tone: {
        action: "bg-[var(--ui-primary)]",
        success: "bg-[var(--ui-success)]",
        danger: "bg-[var(--ui-danger)]",
        sale: "bg-[var(--ui-sale)]",
      },
    },
    defaultVariants: { tone: "action" },
  },
);

export interface ProgressProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children">,
    VariantProps<typeof progressTrackVariants> {
  tone?: "action" | "success" | "danger" | "sale";
  state?: "determinate" | "complete" | "indeterminate";
  value?: number;
  max?: number;
  label?: ReactNode;
  showValue?: boolean;
  /** One sentence rendered under the bar. */
  message?: ReactNode;
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(
  (
    {
      className,
      variant,
      tone,
      state,
      value,
      max = 100,
      label,
      showValue = false,
      message,
      "aria-label": ariaLabel,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const labelId = `progress-label-${generatedId}`;
    const resolvedState = state ?? "determinate";
    const isIndeterminate = resolvedState === "indeterminate";
    const safeMax = max > 0 ? max : 100;
    const resolvedValue =
      typeof value === "number"
        ? Math.min(Math.max(value, 0), safeMax)
        : resolvedState === "complete"
          ? safeMax
          : 0;
    const percent =
      resolvedState === "complete"
        ? 100
        : isIndeterminate
          ? undefined
          : (resolvedValue / safeMax) * 100;

    return (
      <div
        ref={ref}
        data-slot="progress"
        data-variant={variant ?? "standard"}
        data-tone={tone ?? "action"}
        data-state={resolvedState}
        className={cn("flex min-w-0 w-full flex-col gap-2", className)}
        {...props}
      >
        {label || showValue ? (
          <div
            data-slot="progress-label"
            data-state={resolvedState}
            className="flex flex-wrap items-baseline justify-between gap-2 text-[var(--ui-font-size-sm)]"
          >
            {label ? (
              <span id={labelId} className="min-w-0 break-words font-medium text-[var(--ui-foreground)]">
                {label}
              </span>
            ) : null}
            {showValue && !isIndeterminate ? (
              <span
                data-slot="progress-value"
                data-state={resolvedState}
                className={cn(
                  "shrink-0 font-semibold tabular-nums text-[var(--ui-foreground)]",
                  resolvedState === "complete" && "text-[var(--ui-success)]",
                )}
              >
                {`${Math.round(percent ?? 0)}%`}
              </span>
            ) : null}
          </div>
        ) : null}

        <div
          role="progressbar"
          aria-labelledby={label ? labelId : undefined}
          aria-label={label ? undefined : ariaLabel ?? "Progress"}
          aria-valuemin={0}
          aria-valuemax={safeMax}
          aria-valuenow={
            isIndeterminate
              ? undefined
              : resolvedState === "complete"
                ? safeMax
                : resolvedValue
          }
          data-slot="progress-track"
          data-state={resolvedState}
          className={cn(
            progressTrackVariants({ variant }),
            isIndeterminate && "ui-progress-indeterminate",
          )}
        >
          <div
            data-slot="progress-indicator"
            data-state={resolvedState}
            style={percent === undefined ? undefined : { width: `${percent}%` }}
            className={cn(
              progressIndicatorVariants({ tone }),
              resolvedState === "complete" && "bg-[var(--ui-success)]",
              isIndeterminate && "w-full",
            )}
          />
        </div>

        {message ? (
          <div
            data-slot="progress-message"
            data-state={resolvedState}
            className={cn(
              "text-[var(--ui-font-size-xs)] leading-relaxed text-[var(--ui-muted-foreground)]",
              resolvedState === "complete" && "text-[var(--ui-success)]",
            )}
          >
            {message}
          </div>
        ) : null}
      </div>
    );
  },
);
Progress.displayName = "Progress";

export { progressIndicatorVariants, progressTrackVariants };
