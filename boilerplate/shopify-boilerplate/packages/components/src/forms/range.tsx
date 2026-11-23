import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const rangeVariants = cva("min-w-0", {
  variants: {
    variant: {
      standard: "grid gap-2",
      panel:
        "grid gap-3 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-subtle)] p-4",
      minimal: "grid gap-1.5",
      dual: "grid gap-3",
    },
  },
  defaultVariants: { variant: "standard" },
});

export type RangeValue = number | [number, number];

export interface RangeProps
  extends Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "size" | "type" | "value" | "defaultValue" | "onChange" | "min" | "max" | "step"
    >,
    VariantProps<typeof rangeVariants> {
  min?: number;
  max?: number;
  step?: number;
  value?: RangeValue;
  defaultValue?: RangeValue;
  onValueChange?: (value: RangeValue) => void;
  /** Toggle the visible readout, or replace it with formatted content. */
  output?: boolean | ((value: RangeValue) => ReactNode);
  /** Format each numeric endpoint shown by the default output. */
  formatValue?: (value: number) => ReactNode;
  updating?: boolean;
  label?: ReactNode;
  help?: ReactNode;
  /** Accessible labels for the two number inputs in the dual variant. */
  startLabel?: string;
  endLabel?: string;
  inputClassName?: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeSingle(value: RangeValue, min: number, max: number): number {
  return clamp(toNumber(value, min), min, max);
}

function normalizePair(value: RangeValue, min: number, max: number): [number, number] {
  const base = Array.isArray(value) ? value : [min, max];
  const first = clamp(toNumber(base[0], min), min, max);
  const second = clamp(toNumber(base[1], max), min, max);
  return first <= second ? [first, second] : [second, first];
}

export const Range = forwardRef<HTMLInputElement, RangeProps>(
  (
    {
      className,
      variant,
      min = 0,
      max = 100,
      step = 1,
      value,
      defaultValue,
      onValueChange,
      output = true,
      formatValue,
      updating = false,
      label,
      help,
      startLabel = "From",
      endLabel = "To",
      inputClassName,
      disabled,
      id,
      name,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const controlId = id ?? generatedId;
    const labelId = `${controlId}-label`;
    const outputId = `${controlId}-output`;
    const helpId = `${controlId}-help`;
    const isDual = variant === "dual";

    const [currentValue, setCurrentValue] = useControllableState<RangeValue>({
      prop: value,
      defaultProp: defaultValue ?? (isDual ? [min, max] : min),
      onChange: onValueChange,
    });

    const pair = normalizePair(currentValue, min, max);
    const single = normalizeSingle(currentValue, min, max);
    const normalizedValue: RangeValue = isDual ? pair : single;
    const span = max - min || 1;
    const startPercent = ((pair[0] - min) / span) * 100;
    const endPercent = ((pair[1] - min) / span) * 100;

    const format = (entry: number) =>
      formatValue ? formatValue(entry) : String(entry);

    const defaultOutput = isDual
      ? `${format(pair[0])} – ${format(pair[1])}`
      : format(single);
    const outputContent =
      typeof output === "function" ? output(normalizedValue) : defaultOutput;
    const showOutput = output !== false;

    const describedBy =
      [
        ariaDescribedBy,
        help !== undefined ? helpId : null,
        showOutput ? outputId : null,
      ]
        .filter(Boolean)
        .join(" ") || undefined;

    const updateSingle = (event: ChangeEvent<HTMLInputElement>) => {
      setCurrentValue(clamp(toNumber(Number(event.target.value), min), min, max));
    };

    const updatePair = (index: 0 | 1, event: ChangeEvent<HTMLInputElement>) => {
      const parsed = Number(event.target.value);
      const next: [number, number] = [...pair];
      next[index] = clamp(toNumber(parsed, index === 0 ? min : max), min, max);
      setCurrentValue(next[0] <= next[1] ? next : [next[1], next[0]]);
    };

    const outputBlock = showOutput ? (
      <output
        htmlFor={isDual ? `${controlId}-start ${controlId}-end` : controlId}
        id={outputId}
        data-slot="range-output"
        data-state={updating ? "updating" : undefined}
        aria-live={updating ? "polite" : undefined}
        className={cn(
          "whitespace-nowrap text-end font-semibold tabular-nums text-[var(--ui-foreground)]",
          updating && "text-[var(--ui-muted-foreground)]",
        )}
      >
        {outputContent}
      </output>
    ) : null;

    if (isDual) {
      return (
        <div
          data-slot="range"
          data-variant="dual"
          data-state={updating ? "updating" : disabled ? "disabled" : "default"}
          aria-busy={updating || undefined}
          role="group"
          aria-labelledby={label !== undefined ? labelId : undefined}
          aria-label={
            label === undefined
              ? (props["aria-label"] as string | undefined) ?? "Range"
              : undefined
          }
          className={cn(rangeVariants({ variant }), className)}
        >
          <div
            data-slot="range-row"
            className="flex min-w-0 flex-wrap items-center justify-between gap-2"
          >
            {label !== undefined ? (
              <span
                id={labelId}
                data-slot="range-label"
                className="font-semibold text-[var(--ui-foreground)]"
              >
                {label}
              </span>
            ) : null}
            {outputBlock}
          </div>

          <div
            data-slot="range-dual-track"
            aria-hidden="true"
            className="h-1.5 rounded-full bg-[var(--ui-muted)]"
            style={{
              background: `linear-gradient(to right, var(--ui-muted) 0 ${startPercent}%, var(--ui-primary) ${startPercent}% ${endPercent}%, var(--ui-muted) ${endPercent}% 100%)`,
            }}
          />

          <div
            data-slot="range-dual-inputs"
            className="grid min-w-0 grid-cols-2 gap-3"
          >
            <label className="grid min-w-0 gap-1 text-sm text-[var(--ui-muted-foreground)]">
              {startLabel}
              <input
                ref={ref}
                id={`${controlId}-start`}
                type="number"
                inputMode="numeric"
                name={name ? `${name}-min` : undefined}
                min={min}
                max={max}
                step={step}
                value={pair[0]}
                disabled={disabled}
                aria-describedby={describedBy}
                data-slot="range-dual-start"
                className={cn(
                  "min-h-[var(--ui-control-height-md)] w-full min-w-0 rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-card)] px-3 py-2 text-base tabular-nums text-[var(--ui-foreground)] ui-focus-ring focus-visible:border-[var(--ui-primary)] disabled:cursor-not-allowed disabled:opacity-55",
                  inputClassName,
                )}
                onChange={(event) => updatePair(0, event)}
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm text-[var(--ui-muted-foreground)]">
              {endLabel}
              <input
                id={`${controlId}-end`}
                type="number"
                inputMode="numeric"
                name={name ? `${name}-max` : undefined}
                min={min}
                max={max}
                step={step}
                value={pair[1]}
                disabled={disabled}
                aria-describedby={describedBy}
                data-slot="range-dual-end"
                className={cn(
                  "min-h-[var(--ui-control-height-md)] w-full min-w-0 rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-card)] px-3 py-2 text-base tabular-nums text-[var(--ui-foreground)] ui-focus-ring focus-visible:border-[var(--ui-primary)] disabled:cursor-not-allowed disabled:opacity-55",
                  inputClassName,
                )}
                onChange={(event) => updatePair(1, event)}
              />
            </label>
          </div>

          {help !== undefined ? (
            <p
              id={helpId}
              data-slot="range-help"
              className="m-0 text-sm text-[var(--ui-muted-foreground)]"
            >
              {help}
            </p>
          ) : null}
        </div>
      );
    }

    return (
      <div
        data-slot="range"
        data-variant={variant ?? "standard"}
        data-state={updating ? "updating" : disabled ? "disabled" : "default"}
        aria-busy={updating || undefined}
        className={cn(rangeVariants({ variant }), className)}
      >
        <div
          data-slot="range-row"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2"
        >
          {label !== undefined ? (
            <label
              htmlFor={controlId}
              id={labelId}
              data-slot="range-label"
              className="font-semibold text-[var(--ui-foreground)]"
            >
              {label}
            </label>
          ) : null}
          {outputBlock}
        </div>

        <input
          ref={ref}
          id={controlId}
          type="range"
          name={name}
          min={min}
          max={max}
          step={step}
          value={single}
          disabled={disabled}
          aria-describedby={describedBy}
          data-slot="range-input"
          className={cn(
            "h-11 w-full min-w-0 cursor-pointer bg-transparent accent-[var(--ui-primary)] ui-focus-ring disabled:cursor-not-allowed disabled:opacity-55",
            "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[var(--ui-muted)]",
            "[&::-webkit-slider-thumb]:-mt-[0.4375rem] [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--ui-primary)] [&::-webkit-slider-thumb]:shadow-[0_0_0_2px_var(--ui-card)]",
            "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-[var(--ui-muted)]",
            "[&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[var(--ui-primary)]",
            variant === "minimal" &&
              "[&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-thumb]:-mt-[0.375rem] [&::-webkit-slider-thumb]:size-4 [&::-moz-range-track]:h-1 [&::-moz-range-thumb]:size-4",
            variant === "panel" &&
              "[&::-webkit-slider-runnable-track]:bg-[var(--ui-card)] [&::-webkit-slider-thumb]:shadow-[0_0_0_2px_var(--ui-subtle)] [&::-moz-range-track]:bg-[var(--ui-card)]",
            inputClassName,
          )}
          onChange={updateSingle}
          {...props}
        />

        {help !== undefined ? (
          <p
            id={helpId}
            data-slot="range-help"
            className="m-0 text-sm text-[var(--ui-muted-foreground)]"
          >
            {help}
          </p>
        ) : null}
      </div>
    );
  },
);
Range.displayName = "Range";

export { rangeVariants };
export type RangeVariant = NonNullable<
  VariantProps<typeof rangeVariants>["variant"]
>;
