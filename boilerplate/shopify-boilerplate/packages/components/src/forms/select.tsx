import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "../icons";
import { cn } from "../lib/cn";
import type { Option } from "../lib/types";

const selectVariants = cva(
  "w-full min-w-0 cursor-pointer rounded-[var(--ui-radius-input)] text-[var(--ui-foreground)] transition-colors ui-focus-ring disabled:cursor-not-allowed disabled:opacity-55",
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
        sm: "min-h-[var(--ui-control-height-sm)] py-1.5 ps-3 text-sm",
        md: "min-h-[var(--ui-control-height-md)] py-2.5 ps-4 text-base",
        lg: "min-h-[var(--ui-control-height-lg)] py-3 ps-5 text-lg",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export type SelectOption = Option;

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size">,
    VariantProps<typeof selectVariants> {
  options?: SelectOption[];
  placeholder?: string;
  /** Marks a select whose only selected option is the empty placeholder. */
  empty?: boolean;
  success?: boolean;
  invalid?: boolean;
  /** Overrides the default down chevron for a single select. */
  chevron?: ReactNode;
  wrapperClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      wrapperClassName,
      variant,
      size = "md",
      options,
      placeholder,
      empty = false,
      success = false,
      invalid = false,
      multiple = false,
      required = false,
      disabled,
      chevron,
      children,
      ...props
    },
    ref,
  ) => {
    const isInvalid = invalid;
    const state = isInvalid ? "invalid" : success ? "success" : disabled ? "disabled" : "default";
    const single = !multiple;

    return (
      <div
        data-slot="select"
        data-variant={variant ?? "outline"}
        data-size={size}
        data-state={state}
        data-empty={empty || undefined}
        className={cn("relative min-w-0", wrapperClassName)}
      >
        <select
          ref={ref}
          multiple={multiple}
          required={required}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          data-slot="select-field"
          className={cn(
            selectVariants({ variant, size }),
            single ? "appearance-none pe-10" : "pe-3",
            variant === "underline" && "ps-0",
            empty && "text-[var(--ui-muted-foreground)]",
            isInvalid &&
              "border-[var(--ui-danger)] focus-visible:border-[var(--ui-danger)]",
            success &&
              "border-[var(--ui-success)] focus-visible:border-[var(--ui-success)]",
            className,
          )}
          {...props}
        >
          {placeholder !== undefined ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options?.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </option>
          ))}
          {children}
        </select>

        {single ? (
          <span
            data-slot="select-chevron"
            aria-hidden="true"
            className="pointer-events-none absolute end-3 top-1/2 inline-flex -translate-y-1/2 items-center justify-center text-[var(--ui-muted-foreground)] [&_svg]:size-4"
          >
            {chevron ?? <ChevronDown />}
          </span>
        ) : null}
      </div>
    );
  },
);
Select.displayName = "Select";

export { selectVariants };
export type SelectVariant = NonNullable<
  VariantProps<typeof selectVariants>["variant"]
>;
export type SelectSize = NonNullable<VariantProps<typeof selectVariants>["size"]>;
