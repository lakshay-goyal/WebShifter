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

const dateInputVariants = cva(
  "w-full min-w-0 rounded-[var(--ui-radius-input)] text-[var(--ui-foreground)] tabular-nums transition-colors ui-focus-ring disabled:cursor-not-allowed disabled:opacity-55 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-65 [&::-webkit-calendar-picker-indicator]:hover:opacity-100 disabled:[&::-webkit-calendar-picker-indicator]:cursor-not-allowed disabled:[&::-webkit-calendar-picker-indicator]:opacity-40",
  {
    variants: {
      variant: {
        outline:
          "border border-[var(--ui-input)] bg-[var(--ui-card)] focus-visible:border-[var(--ui-primary)]",
        filled:
          "border border-transparent bg-[var(--ui-muted)] focus-visible:border-[var(--ui-primary)]",
        underline:
          "rounded-none border-0 border-b border-[var(--ui-input)] bg-transparent focus-visible:border-[var(--ui-primary)]",
      },
      size: {
        sm: "min-h-[var(--ui-control-height-sm)] px-3 py-1.5 text-sm",
        md: "min-h-[var(--ui-control-height-md)] px-4 py-2.5 text-base",
        lg: "min-h-[var(--ui-control-height-lg)] px-5 py-3 text-lg",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export interface DateInputProps
  extends Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "size" | "type" | "value" | "defaultValue" | "onChange"
    >,
    VariantProps<typeof dateInputVariants> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  invalid?: boolean;
  success?: boolean;
  label?: ReactNode;
  description?: ReactNode;
  wrapperClassName?: string;
}

export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(
  (
    {
      className,
      wrapperClassName,
      variant,
      size = "md",
      value,
      defaultValue,
      onValueChange,
      onChange,
      invalid = false,
      success = false,
      label,
      description,
      disabled,
      id,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const controlId = id ?? generatedId;
    const descriptionId = `${generatedId}-description`;
    const [currentValue, setCurrentValue] = useControllableState<string>({
      prop: value,
      defaultProp: defaultValue ?? "",
      onChange: onValueChange,
    });

    const describedBy =
      [ariaDescribedBy, description !== undefined ? descriptionId : null]
        .filter(Boolean)
        .join(" ") || undefined;
    const state = invalid ? "invalid" : success ? "success" : disabled ? "disabled" : "default";

    return (
      <div
        data-slot="date-input"
        data-variant={variant ?? "outline"}
        data-size={size}
        data-state={state}
        className={cn("grid min-w-0 gap-2", wrapperClassName)}
      >
        {label !== undefined ? (
          <label
            htmlFor={controlId}
            data-slot="date-input-label"
            className={cn(
              "text-sm font-semibold text-[var(--ui-foreground)]",
              invalid && "text-[var(--ui-danger)]",
              disabled && "text-[var(--ui-muted-foreground)]",
            )}
          >
            {label}
          </label>
        ) : null}

        <input
          ref={ref}
          id={controlId}
          type="date"
          value={currentValue}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          data-slot="date-input-field"
          className={cn(
            dateInputVariants({ variant, size }),
            variant === "underline" && "px-0",
            invalid &&
              "border-[var(--ui-danger)] focus-visible:border-[var(--ui-danger)]",
            success &&
              "border-[var(--ui-success)] focus-visible:border-[var(--ui-success)]",
            className,
          )}
          onChange={(event) => {
            setCurrentValue(event.target.value);
            onChange?.(event);
          }}
          {...props}
        />

        {description !== undefined ? (
          <p
            id={descriptionId}
            data-slot="date-input-description"
            className={cn(
              "m-0 text-sm text-[var(--ui-muted-foreground)]",
              invalid && "text-[var(--ui-danger)]",
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
    );
  },
);
DateInput.displayName = "DateInput";

export { dateInputVariants };
export type DateInputVariant = NonNullable<
  VariantProps<typeof dateInputVariants>["variant"]
>;
export type DateInputSize = NonNullable<
  VariantProps<typeof dateInputVariants>["size"]
>;
