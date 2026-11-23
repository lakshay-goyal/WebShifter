import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  useState,
  type ChangeEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";
import { Minus, Plus } from "../icons";

export type QuantitySelectorVariant =
  | "outline"
  | "soft"
  | "separated"
  | "inline"
  | "pill"
  | "select";
export type QuantitySelectorSize = "sm" | "md" | "lg" | "small" | "medium" | "large";
export type QuantitySelectorState = "default" | "invalid" | "at-min" | "at-max";

type CanonicalSize = Exclude<QuantitySelectorSize, "small" | "medium" | "large">;

function normalizeSize(size: QuantitySelectorSize | null | undefined): CanonicalSize {
  if (size === "small") return "sm";
  if (size === "medium") return "md";
  if (size === "large") return "lg";
  return size ?? "md";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const quantityVariants = cva("inline-flex flex-col items-start gap-1 text-[var(--ui-foreground)]", {
  variants: {
    size: {
      sm: "text-sm",
      md: "text-sm",
      lg: "text-base",
    },
  },
  defaultVariants: { size: "md" },
});

const controlVariants = cva("inline-flex items-stretch", {
  variants: {
    variant: {
      outline:
        "overflow-hidden rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-background)]",
      soft: "overflow-hidden rounded-[var(--ui-radius-input)] bg-[var(--ui-muted)]",
      separated: "items-center gap-2",
      inline: "gap-1",
      pill: "overflow-hidden rounded-[var(--ui-radius-full)] border border-[var(--ui-input)] bg-[var(--ui-background)]",
      select: "hidden",
    },
    state: {
      default: "",
      invalid: "border-[var(--ui-danger)]",
      "at-min": "",
      "at-max": "",
    },
  },
  defaultVariants: { variant: "outline", state: "default" },
});

const stepVariants = cva(
  "inline-flex shrink-0 items-center justify-center text-[var(--ui-foreground)] transition-colors hover:bg-[var(--ui-muted)] disabled:cursor-not-allowed disabled:opacity-40 ui-focus-ring",
  {
    variants: {
      variant: {
        outline: "",
        soft: "hover:bg-[color-mix(in_oklab,var(--ui-muted)_82%,var(--ui-foreground))]",
        separated:
          "rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-background)]",
        inline: "rounded-[var(--ui-radius-sm)]",
        pill: "",
        select: "hidden",
      },
      size: {
        sm: "h-[var(--ui-control-height-sm)] w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11",
        md: "h-[var(--ui-control-height-md)] w-10",
        lg: "h-[var(--ui-control-height-lg)] w-11",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

const inputVariants = cva(
  "min-w-0 bg-transparent text-center tabular-nums text-[var(--ui-foreground)] outline-none ui-focus-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
  {
    variants: {
      size: {
        sm: "h-[var(--ui-control-height-sm)] w-10 text-sm [@media(pointer:coarse)]:h-11",
        md: "h-[var(--ui-control-height-md)] w-12 text-sm",
        lg: "h-[var(--ui-control-height-lg)] w-14 text-base",
      },
    },
    defaultVariants: { size: "md" },
  },
);

const selectVariants = cva(
  "w-full max-w-full rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-background)] px-3 text-[var(--ui-foreground)] ui-focus-ring",
  {
    variants: {
      size: {
        sm: "h-[var(--ui-control-height-sm)] text-sm [@media(pointer:coarse)]:h-11",
        md: "h-[var(--ui-control-height-md)] text-sm",
        lg: "h-[var(--ui-control-height-lg)] text-base",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export interface QuantitySelectorProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "defaultValue"> {
  variant?: QuantitySelectorVariant;
  size?: QuantitySelectorSize;
  state?: QuantitySelectorState;
  min?: number;
  max?: number;
  step?: number;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  name?: string;
  disabled?: boolean;
  label?: string;
  help?: ReactNode;
  error?: ReactNode;
  decreaseLabel?: string;
  increaseLabel?: string;
}

export const QuantitySelector = forwardRef<HTMLDivElement, QuantitySelectorProps>(
  (
    {
      className,
      variant = "outline",
      size,
      state,
      min = 1,
      max = 10,
      step: stepProp = 1,
      value,
      defaultValue,
      onValueChange,
      name = "quantity",
      disabled = false,
      label,
      help,
      error,
      decreaseLabel = "Decrease quantity",
      increaseLabel = "Increase quantity",
      id,
      ...props
    },
    ref,
  ) => {
    const resolvedSize = normalizeSize(size);
    const generatedId = useId();
    const inputId = id ?? `${generatedId}-quantity`;
    const labelId = `${inputId}-label`;
    const helpId = `${inputId}-help`;
    const errorId = `${inputId}-error`;
    const step = stepProp > 0 ? stepProp : 1;

    const [currentValue, setCurrentValue] = useControllableState<number>({
      prop: value,
      defaultProp: clamp(defaultValue ?? min, min, max),
      onChange: onValueChange,
    });
    const [draft, setDraft] = useState<string | null>(null);
    const resolvedValue = clamp(currentValue, min, max);
    const boundState: QuantitySelectorState =
      resolvedValue <= min ? "at-min" : resolvedValue >= max ? "at-max" : "default";
    const declaredState = state && state !== "default" ? state : boundState;
    const isInvalid = declaredState === "invalid";
    const isDisabled = disabled;
    const displayValue = draft ?? String(resolvedValue);
    const describedBy =
      [help ? helpId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
    const effectiveLabel = label ?? "Quantity";

    const commit = (next: number) => {
      setDraft(null);
      const clamped = clamp(next, min, max);
      if (clamped !== resolvedValue) setCurrentValue(clamped);
    };

    const stepBy = (direction: 1 | -1) => {
      if (isDisabled) return;
      commit(resolvedValue + direction * step);
    };

    const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
      const raw = event.target.value;
      setDraft(raw);
      if (raw.trim() === "") return;
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
        setCurrentValue(parsed);
      }
    };

    const handleBlur = () => {
      const parsed = draft === null ? resolvedValue : Number(draft);
      commit(Number.isFinite(parsed) ? parsed : resolvedValue);
    };

    const labelClass = cn(
      "text-sm font-medium text-[var(--ui-foreground)]",
      variant === "inline" && "sr-only",
    );

    const describedByProps = {
      "aria-describedby": describedBy,
      "aria-invalid": isInvalid || undefined,
    };

    if (variant === "select") {
      const quantities: number[] = [];
      for (let next = min; next <= max; next += step) quantities.push(next);
      if (!quantities.includes(resolvedValue)) {
        quantities.push(resolvedValue);
        quantities.sort((a, b) => a - b);
      }
      return (
        <div
          ref={ref}
          data-slot="quantity-selector"
          data-variant={variant}
          data-size={resolvedSize}
          data-state={declaredState}
          className={cn(quantityVariants({ size: resolvedSize }), className)}
          {...props}
        >
          <label id={labelId} htmlFor={inputId} className={labelClass}>
            {effectiveLabel}
          </label>
          <select
            id={inputId}
            name={name}
            value={resolvedValue}
            disabled={isDisabled}
            className={selectVariants({ size: resolvedSize })}
            onChange={(event) => commit(Number(event.target.value))}
            {...describedByProps}
          >
            {quantities.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {help ? (
            <span id={helpId} data-slot="quantity-help" className="text-xs text-[var(--ui-muted-foreground)]">
              {help}
            </span>
          ) : null}
          {error ? (
            <span id={errorId} data-slot="quantity-error" role="alert" className="text-xs text-[var(--ui-danger)]">
              {error}
            </span>
          ) : null}
          <span aria-live="polite" className="sr-only">
            {`${effectiveLabel}: ${resolvedValue}`}
          </span>
        </div>
      );
    }

    return (
      <div
        ref={ref}
        data-slot="quantity-selector"
        data-variant={variant}
        data-size={resolvedSize}
        data-state={declaredState}
        role="group"
        aria-labelledby={labelId}
        className={cn(quantityVariants({ size: resolvedSize }), className)}
        {...props}
      >
        <label id={labelId} htmlFor={inputId} className={labelClass}>
          {effectiveLabel}
        </label>
        <div
          data-slot="quantity-control"
          className={controlVariants({ variant, state: declaredState })}
        >
          <button
            type="button"
            data-slot="quantity-decrease"
            aria-label={decreaseLabel}
            disabled={isDisabled || resolvedValue <= min}
            className={stepVariants({ variant, size: resolvedSize })}
            onClick={() => stepBy(-1)}
          >
            <Minus className="h-4 w-4" />
          </button>
          <input
            id={inputId}
            data-slot="quantity-input"
            type="number"
            inputMode="numeric"
            name={name}
            min={min}
            max={max}
            step={step}
            value={displayValue}
            disabled={isDisabled}
            className={inputVariants({ size: resolvedSize })}
            onChange={handleInputChange}
            onBlur={handleBlur}
            {...describedByProps}
          />
          <button
            type="button"
            data-slot="quantity-increase"
            aria-label={increaseLabel}
            disabled={isDisabled || resolvedValue >= max}
            className={stepVariants({ variant, size: resolvedSize })}
            onClick={() => stepBy(1)}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <span aria-live="polite" className="sr-only">
          {`${effectiveLabel}: ${resolvedValue}`}
        </span>
        {help ? (
          <span id={helpId} data-slot="quantity-help" className="mt-1 block text-xs text-[var(--ui-muted-foreground)]">
            {help}
          </span>
        ) : null}
        {error ? (
          <span id={errorId} data-slot="quantity-error" role="alert" className="mt-1 block text-xs text-[var(--ui-danger)]">
            {error}
          </span>
        ) : null}
      </div>
    );
  },
);
QuantitySelector.displayName = "QuantitySelector";

export { quantityVariants, stepVariants as quantityStepVariants };
