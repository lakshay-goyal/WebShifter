import { cva } from "class-variance-authority";
import { forwardRef, useId, type HTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";
import { Star } from "../icons";

export type RatingVariant = "stars" | "compact" | "chip" | "panel" | "input";
export type RatingSize = "xs" | "sm" | "md" | "lg";
export type RatingState = "default" | "empty";
export type RatingTone = "success" | "rating";

const ratingVariants = cva("text-[var(--ui-foreground)]", {
  variants: {
    variant: {
      stars: "inline-flex flex-wrap items-center gap-2",
      compact: "inline-flex flex-wrap items-center gap-1.5",
      chip: "inline-flex items-center gap-1 rounded-[var(--ui-radius-badge)] px-2 py-0.5 font-semibold",
      panel: "flex flex-col items-start gap-2 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
      input: "flex flex-col gap-2 border-0 p-0",
    },
    size: {
      xs: "text-xs",
      sm: "text-sm",
      md: "text-sm",
      lg: "text-base",
    },
    state: {
      default: "",
      empty: "text-[var(--ui-muted-foreground)]",
    },
    tone: {
      success: "",
      rating: "",
    },
  },
  defaultVariants: { variant: "stars", size: "md", state: "default", tone: "success" },
  compoundVariants: [
    {
      variant: "chip",
      tone: "success",
      class: "bg-[var(--ui-success)] text-[var(--ui-success-foreground)]",
    },
    {
      variant: "chip",
      tone: "rating",
      class: "bg-[var(--ui-rating-subtle)] text-[var(--ui-rating)]",
    },
  ],
});

const starSizes: Record<RatingSize, string> = {
  xs: "h-3 w-3",
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-5 w-5",
};

function formatScore(value: number, locale?: string | string[]): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

function buildSentence(
  value: number,
  max: number,
  count: number | undefined,
  label: string | undefined,
  empty: boolean,
  locale?: string | string[],
): string {
  const prefix = label ? `${label}: ` : "";
  if (empty) return `${prefix}No ratings yet`;
  const reviews =
    count === undefined ? "" : `, ${count} ${count === 1 ? "review" : "reviews"}`;
  return `${prefix}${formatScore(value, locale)} out of ${max} stars${reviews}`;
}

function Stars({
  value,
  max,
  size,
}: {
  value: number;
  max: number;
  size: RatingSize;
}) {
  const iconClass = starSizes[size];
  return (
    <span data-slot="rating-stars" className="inline-flex items-center gap-0.5" aria-hidden="true">
      {Array.from({ length: max }, (_, index) => {
        const fraction = Math.max(0, Math.min(1, value - index));
        return (
          <span key={index} className="relative inline-flex">
            <Star
              className={cn(
                iconClass,
                "text-[color-mix(in_oklab,var(--ui-border-strong)_82%,transparent)]",
              )}
            />
            {fraction > 0 ? (
              <span
                className="absolute inset-y-0 left-0 overflow-hidden"
                style={{ width: `${fraction * 100}%` }}
              >
                <Star className={cn(iconClass, "text-[var(--ui-rating-star)]")} fill="currentColor" />
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}

export interface RatingProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "children"> {
  value?: number;
  defaultValue?: number;
  /** Defaults to 5. */
  max?: number;
  /** Real review count; never synthesise one. */
  count?: number;
  /** Group or summary label, e.g. "Customer rating". */
  label?: string;
  /** Turns the input variant into a real form control. */
  onChange?: (value: number) => void;
  readOnly?: boolean;
  variant?: RatingVariant;
  size?: RatingSize;
  state?: RatingState;
  /** Chip variant only. */
  tone?: RatingTone;
  locale?: string | string[];
}

export const Rating = forwardRef<HTMLDivElement, RatingProps>(
  (
    {
      className,
      value,
      defaultValue,
      max = 5,
      count,
      label,
      onChange,
      readOnly = false,
      variant = "stars",
      size = "md",
      state,
      tone = "success",
      locale,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const groupName = id ?? `${generatedId}-rating`;
    const [currentValue, setCurrentValue] = useControllableState<number>({
      prop: value,
      defaultProp: defaultValue ?? 0,
      onChange,
    });

    const empty = state === "empty" || currentValue <= 0;
    const resolvedState: RatingState = empty ? "empty" : "default";
    const isInteractiveInput = variant === "input" && !readOnly && onChange !== undefined;
    const sentence = buildSentence(
      currentValue,
      max,
      count,
      label,
      empty && !isInteractiveInput,
      locale,
    );

    if (variant === "input" && isInteractiveInput) {
      return (
        <div
          ref={ref}
          data-slot="rating"
          data-variant="input"
          data-size={size}
          data-state={resolvedState}
          data-tone={tone}
          className={cn(ratingVariants({ variant, size, state: resolvedState, tone }), className)}
          {...props}
        >
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" data-slot="rating-input">
            <legend className="mb-1 text-sm font-medium text-[var(--ui-foreground)]">
              {label ?? "Your rating"}
            </legend>
            <div className="inline-flex items-center gap-1" role="radiogroup" aria-label={label ?? "Your rating"}>
              {Array.from({ length: max }, (_, index) => {
                const option = index + 1;
                const filled = option <= currentValue;
                return (
                  <label
                    key={option}
                    data-slot="rating-input-option"
                    data-selected={currentValue === option ? "true" : "false"}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--ui-radius-sm)] p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ui-ring)] has-[:focus-visible]:ring-offset-2 data-[selected=true]:bg-[var(--ui-accent)]"
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={groupName}
                      value={option}
                      checked={currentValue === option}
                      disabled={!isInteractiveInput}
                      onChange={() => setCurrentValue(option)}
                    />
                    <Star
                      className={cn(
                        starSizes[size],
                        filled
                          ? "text-[var(--ui-rating-star)]"
                          : "text-[color-mix(in_oklab,var(--ui-border-strong)_82%,transparent)]",
                      )}
                      fill={filled ? "currentColor" : "none"}
                    />
                    <span className="sr-only">
                      {option} {option === 1 ? "star" : "stars"}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <span aria-live="polite" className="sr-only">
            {sentence}
          </span>
        </div>
      );
    }

    const displayVariant = variant === "input" ? "stars" : variant;
    const score = formatScore(currentValue, locale);

    return (
      <div
        ref={ref}
        role="img"
        aria-label={sentence}
        data-slot="rating"
        data-variant={displayVariant}
        data-size={size}
        data-state={resolvedState}
        data-tone={tone}
        className={cn(
          ratingVariants({ variant: displayVariant, size, state: resolvedState, tone }),
          className,
        )}
        {...props}
      >
        {empty ? (
          <span data-slot="rating-empty" className="text-[var(--ui-muted-foreground)]">
            No ratings yet
          </span>
        ) : (
          <>
            {displayVariant === "panel" ? (
              <span className="text-2xl font-bold tabular-nums text-[var(--ui-foreground)]">
                {score}
              </span>
            ) : null}
            {displayVariant === "chip" ? (
              <Star className={cn(starSizes[size], "shrink-0")} fill="currentColor" aria-hidden="true" />
            ) : (
              <Stars value={currentValue} max={max} size={size} />
            )}
            {displayVariant !== "chip" ? (
              <span data-slot="rating-score" className="font-semibold tabular-nums">
                {score}
              </span>
            ) : null}
            {displayVariant !== "chip" ? (
              <span data-slot="rating-out-of" className="text-[var(--ui-muted-foreground)]">
                out of {max}
              </span>
            ) : null}
            {displayVariant === "chip" ? (
              <span data-slot="rating-score" className="tabular-nums">
                {score}
              </span>
            ) : null}
            {count !== undefined ? (
              <span data-slot="rating-count" className="text-[var(--ui-muted-foreground)]">
                ({count})
              </span>
            ) : null}
            {label && displayVariant === "panel" ? (
              <span data-slot="rating-label" className="text-[var(--ui-muted-foreground)]">
                {label}
              </span>
            ) : null}
          </>
        )}
      </div>
    );
  },
);
Rating.displayName = "Rating";

export { ratingVariants };

