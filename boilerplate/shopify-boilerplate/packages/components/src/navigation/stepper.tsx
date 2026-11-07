import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Check } from "../icons";
import { cn } from "../lib/cn";

export const stepperVariants = cva("min-w-0", {
  variants: {
    variant: {
      line: "",
      cards: "",
      vertical: "",
      progress: "",
    },
    size: {
      md: "",
      compact: "",
    },
  },
  defaultVariants: { variant: "line", size: "md" },
});

const stepperListVariants = cva("m-0 flex list-none flex-wrap items-start p-0", {
  variants: {
    variant: {
      line: "gap-4",
      cards: "grid grid-cols-[repeat(auto-fit,minmax(min(14rem,100%),1fr))] gap-4",
      vertical: "grid gap-4",
      progress: "grid grid-cols-[repeat(auto-fit,minmax(min(3.5rem,100%),1fr))] gap-4",
    },
    size: {
      md: "",
      compact: "gap-2",
    },
  },
  defaultVariants: { variant: "line", size: "md" },
});

const stepperItemVariants = cva("min-w-0 [overflow-wrap:anywhere]", {
  variants: {
    variant: {
      line: "flex-1 basis-32 border-t-2 border-t-[var(--step-accent)] pt-3",
      cards:
        "flex-1 basis-56 rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] border-t-2 border-t-[var(--step-accent)] bg-[var(--ui-card)] p-4",
      vertical: "border-s-2 border-s-[var(--step-accent)] ps-4",
      progress: "p-0",
    },
    state: {
      complete: "[--step-accent:var(--ui-success)]",
      current: "[--step-accent:var(--ui-primary)]",
      upcoming: "[--step-accent:var(--ui-border)]",
      error: "[--step-accent:var(--ui-danger)]",
    },
  },
  defaultVariants: { variant: "line", state: "upcoming" },
});

export type StepperVariant = NonNullable<VariantProps<typeof stepperVariants>["variant"]>;
export type StepperSize = NonNullable<VariantProps<typeof stepperVariants>["size"]>;
export type StepState = NonNullable<VariantProps<typeof stepperItemVariants>["state"]>;

export interface StepperItem {
  label: ReactNode;
  description?: ReactNode;
  href?: string;
  state?: StepState;
}

export interface StepperProps extends HTMLAttributes<HTMLDivElement> {
  variant?: StepperVariant;
  size?: StepperSize;
  /** Fallback state for items that do not set one. */
  state?: StepState;
  /** 1-based index of the step the visitor is on. */
  current?: number;
  progressLabel?: ReactNode;
  items: StepperItem[];
}

const stateWords: Record<StepState, string> = {
  complete: "Completed",
  current: "Current step",
  upcoming: "Upcoming",
  error: "Needs attention",
};

export const Stepper = forwardRef<HTMLDivElement, StepperProps>(
  (
    {
      variant = "line",
      size = "md",
      state,
      current = 1,
      progressLabel,
      items,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const total = items.length;
    const resolved = items.map((item, index) => {
      const position = index + 1;
      return item.state ?? (position < current ? "complete" : position === current ? "current" : state ?? "upcoming");
    });
    const completed = resolved.filter((value) => value === "complete").length;

    return (
      <div
        ref={ref}
        data-slot="stepper"
        data-variant={variant}
        data-size={size}
        className={cn(stepperVariants({ variant, size }), className)}
        {...props}
      >
        {variant === "progress" ? (
          <p
            data-slot="stepper-progress-label"
            aria-live="polite"
            className="m-0 mb-2 text-sm font-semibold text-[var(--ui-muted-foreground)]"
          >
            {progressLabel ?? `${completed} of ${total} complete`}
          </p>
        ) : null}

        <ol
          data-slot="stepper-list"
          data-variant={variant}
          data-size={size}
          className={cn(stepperListVariants({ variant, size }))}
        >
          {items.map((item, index) => {
            const itemState = resolved[index] ?? "upcoming";
            const isCurrent = index + 1 === current;
            return (
              <li
                key={index}
                data-slot="stepper-item"
                data-state={itemState}
                data-current={isCurrent ? "true" : undefined}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  stepperItemVariants({ variant, state: itemState }),
                  isCurrent ? "font-semibold" : undefined,
                )}
              >
                <div
                  className={cn(
                    "min-w-0",
                    variant === "progress" ? "block" : "flex items-start gap-3",
                  )}
                >
                  <StepMarker state={itemState} index={index} variant={variant} size={size} />
                  <div className={cn("min-w-0", variant === "progress" ? "mt-2" : undefined)}>
                    <div className="flex min-w-0 items-baseline gap-1">
                      {item.href ? (
                        <a
                          href={item.href}
                          data-slot="stepper-label"
                          className={cn(
                            "min-w-0 rounded-[var(--ui-radius-sm)] font-medium text-[var(--ui-card-foreground)] no-underline underline-offset-[0.2em] transition-colors ui-focus-ring hover:underline",
                            itemState === "error" ? "text-[var(--ui-danger)]" : undefined,
                            isCurrent ? "text-[var(--ui-primary)]" : undefined,
                            variant === "progress" ? "text-sm" : undefined,
                          )}
                        >
                          {item.label}
                        </a>
                      ) : (
                        <span
                          data-slot="stepper-label"
                          className={cn(
                            "min-w-0 font-medium text-[var(--ui-card-foreground)]",
                            itemState === "error" ? "text-[var(--ui-danger)]" : undefined,
                            isCurrent ? "text-[var(--ui-primary)]" : undefined,
                            variant === "progress" ? "text-sm" : undefined,
                          )}
                        >
                          {item.label}
                        </span>
                      )}
                      <span className="sr-only">{stateWords[itemState]}</span>
                    </div>
                    {item.description && variant !== "progress" ? (
                      <p
                        data-slot="stepper-description"
                        className={cn(
                          "m-0 mt-1 text-sm text-[var(--ui-muted-foreground)]",
                          itemState === "error" ? "text-[var(--ui-danger)]" : undefined,
                        )}
                      >
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {children}
      </div>
    );
  },
);
Stepper.displayName = "Stepper";

function StepMarker({
  state,
  index,
  variant,
  size,
}: {
  state: StepState;
  index: number;
  variant: StepperVariant;
  size: StepperSize;
}) {
  if (variant === "progress") {
    return (
      <span
        aria-hidden="true"
        data-slot="stepper-marker"
        className="block h-1.5 w-full rounded-full bg-[var(--step-accent)]"
      />
    );
  }

  const tone =
    state === "complete"
      ? "bg-[var(--ui-success-subtle)] text-[var(--ui-success)]"
      : state === "current"
        ? "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]"
        : state === "error"
          ? "bg-[var(--ui-danger-subtle)] text-[var(--ui-danger)]"
          : "bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]";

  return (
    <span
      aria-hidden="true"
      data-slot="stepper-marker"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums",
        size === "compact" ? "size-6" : "size-8",
        tone,
      )}
    >
      {state === "complete" ? <Check className="size-4" /> : index + 1}
    </span>
  );
}
