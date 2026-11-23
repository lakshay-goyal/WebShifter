import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useContext,
  type ChangeEvent,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const radioVariants = cva(
  "group flex min-w-0 cursor-pointer items-start text-[var(--ui-foreground)] transition-colors",
  {
    variants: {
      variant: {
        plain: "py-1",
        soft: "rounded-[var(--ui-radius-md)] bg-[var(--ui-subtle)] px-3 py-2.5",
        tile: "rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-card)] px-4 py-3",
      },
      size: {
        sm: "gap-2 text-sm",
        md: "gap-3 text-base",
      },
    },
    defaultVariants: { variant: "plain", size: "md" },
  },
);

type RadioGroupContextValue = {
  name?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

export interface RadioGroupProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "defaultValue"> {
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: "vertical" | "horizontal";
  children?: ReactNode;
}

export const RadioGroup = forwardRef<HTMLDivElement, RadioGroupProps>(
  (
    {
      className,
      name,
      value,
      defaultValue,
      onValueChange,
      orientation = "vertical",
      children,
      ...props
    },
    ref,
  ) => {
    const [currentValue, setCurrentValue] = useControllableState<string>({
      prop: value,
      defaultProp: defaultValue,
      onChange: onValueChange,
    });

    return (
      <RadioGroupContext.Provider
        value={{ name, value: currentValue, onValueChange: setCurrentValue }}
      >
        <div
          ref={ref}
          role="radiogroup"
          aria-orientation={orientation}
          data-slot="radio-group"
          data-orientation={orientation}
          className={cn(
            "flex min-w-0 gap-1",
            orientation === "vertical" ? "flex-col" : "flex-row flex-wrap gap-x-4",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </RadioGroupContext.Provider>
    );
  },
);
RadioGroup.displayName = "RadioGroup";

export interface RadioProps
  extends Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "size" | "type" | "checked" | "defaultChecked" | "onChange" | "value"
    >,
    VariantProps<typeof radioVariants> {
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  state?: "default" | "sold-out";
  invalid?: boolean;
  label?: ReactNode;
  description?: ReactNode;
  price?: ReactNode;
  children?: ReactNode;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  (
    {
      className,
      variant,
      size = "md",
      value,
      checked,
      defaultChecked,
      onCheckedChange,
      onChange,
      state = "default",
      invalid = false,
      label,
      description,
      price,
      children,
      disabled,
      name,
      ...props
    },
    ref,
  ) => {
    const group = useContext(RadioGroupContext);
    const inGroup = group !== null && value !== undefined;
    const resolvedChecked =
      checked !== undefined
        ? checked
        : inGroup
          ? group.value === value
          : undefined;

    const [isChecked, setChecked] = useControllableState<boolean>({
      prop: resolvedChecked,
      defaultProp: defaultChecked ?? false,
      onChange: onCheckedChange,
    });

    const isSoldOut = state === "sold-out";
    const isDisabled = disabled || isSoldOut;
    const content = label ?? children;

    return (
      <label
        data-slot="radio"
        data-variant={variant ?? "plain"}
        data-size={size}
        data-state={isSoldOut ? "sold-out" : isChecked ? "selected" : "unselected"}
        data-invalid={invalid || undefined}
        className={cn(
          radioVariants({ variant, size }),
          isDisabled && "cursor-not-allowed text-[var(--ui-muted-foreground)]",
          !isDisabled && variant === "tile" && "hover:border-[var(--ui-border-strong)]",
          isChecked &&
            variant !== "plain" &&
            "border-[var(--ui-primary)] bg-[var(--ui-accent)]",
          isSoldOut &&
            variant === "tile" &&
            "border-[var(--ui-border)] bg-[var(--ui-subtle)]",
          invalid && "border-[var(--ui-danger)]",
          className,
        )}
      >
        <input
          ref={ref}
          type="radio"
          name={name ?? group?.name}
          value={value}
          checked={isChecked}
          disabled={isDisabled}
          aria-invalid={invalid || undefined}
          data-slot="radio-input"
          className="peer sr-only"
          onChange={(event) => {
            setChecked(event.target.checked);
            if (group && value !== undefined) {
              group.onValueChange?.(value);
            }
            onChange?.(event);
          }}
          {...props}
        />

        <span
          data-slot="radio-indicator"
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid shrink-0 place-items-center rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--ui-ring)]",
            size === "sm" ? "size-4" : "size-5",
            isChecked
              ? "border-[var(--ui-primary)] bg-[var(--ui-primary)]"
              : "border-[var(--ui-border-strong)] bg-[var(--ui-card)]",
            invalid && !isChecked && "border-[var(--ui-danger)]",
            isDisabled && "opacity-55",
          )}
        >
          {isChecked ? (
            <span className="block size-2 rounded-full bg-[var(--ui-primary-foreground)]" />
          ) : null}
        </span>

        {content !== undefined || description !== undefined || price !== undefined ? (
          <span data-slot="radio-text" className="min-w-0 flex-1">
            <span className="flex items-start gap-3">
              <span className="min-w-0 flex-1">
                {content !== undefined ? (
                  <span data-slot="radio-label" className="block break-words">
                    {content}
                  </span>
                ) : null}
                {description !== undefined ? (
                  <span
                    data-slot="radio-description"
                    className="mt-1 block text-sm font-normal text-[var(--ui-muted-foreground)]"
                  >
                    {description}
                  </span>
                ) : null}
              </span>
              {price !== undefined ? (
                <span
                  data-slot="radio-price"
                  className={cn(
                    "ms-auto shrink-0 whitespace-nowrap ps-2 font-semibold",
                    isSoldOut && "font-normal text-[var(--ui-muted-foreground)]",
                  )}
                >
                  {price}
                </span>
              ) : null}
            </span>
          </span>
        ) : null}
      </label>
    );
  },
);
Radio.displayName = "Radio";

export { radioVariants };
export type RadioVariant = NonNullable<
  VariantProps<typeof radioVariants>["variant"]
>;
export type RadioSize = NonNullable<VariantProps<typeof radioVariants>["size"]>;
