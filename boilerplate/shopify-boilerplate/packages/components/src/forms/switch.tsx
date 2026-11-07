import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const switchVariants = cva(
  "group flex min-w-0 cursor-pointer text-[var(--ui-foreground)] transition-colors",
  {
    variants: {
      variant: {
        plain: "items-center gap-3",
        row: "w-full items-center justify-between gap-4 rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-card)] px-4 py-3",
        tile: "w-full items-start justify-between gap-4 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] px-4 py-4",
      },
      size: {
        sm: "gap-2 text-sm",
        md: "text-base",
      },
    },
    defaultVariants: { variant: "plain", size: "md" },
  },
);

export interface SwitchProps
  extends Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "size" | "type" | "checked" | "defaultChecked" | "onChange"
    >,
    VariantProps<typeof switchVariants> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  label?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(
  (
    {
      className,
      variant,
      size = "md",
      checked,
      defaultChecked,
      onCheckedChange,
      onChange,
      label,
      description,
      children,
      disabled,
      ...props
    },
    ref,
  ) => {
    const [isChecked, setChecked] = useControllableState<boolean>({
      prop: checked,
      defaultProp: defaultChecked ?? false,
      onChange: onCheckedChange,
    });

    const content = label ?? children;
    const stacked = variant === "row" || variant === "tile";

    return (
      <label
        data-slot="switch"
        data-variant={variant ?? "plain"}
        data-size={size}
        data-state={isChecked ? "on" : "off"}
        className={cn(
          switchVariants({ variant, size }),
          isChecked && variant === "tile" && "border-[var(--ui-primary)]",
          disabled && "cursor-not-allowed text-[var(--ui-muted-foreground)]",
          className,
        )}
      >
        <input
          ref={ref}
          type="checkbox"
          role="switch"
          checked={isChecked}
          disabled={disabled}
          aria-checked={isChecked}
          data-slot="switch-input"
          className="peer sr-only"
          onChange={(event) => {
            setChecked(event.target.checked);
            onChange?.(event);
          }}
          {...props}
        />

        <span
          data-slot="switch-track"
          aria-hidden="true"
          className={cn(
            "relative inline-flex shrink-0 items-center rounded-full bg-[var(--ui-border)] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--ui-ring)]",
            size === "sm" ? "h-5 w-9" : "h-6 w-11",
            isChecked && "bg-[var(--ui-primary)]",
            disabled && "bg-[var(--ui-subtle)]",
            stacked && "order-2",
            variant === "tile" && "mt-0.5",
          )}
        >
          <span
            data-slot="switch-thumb"
            className={cn(
              "pointer-events-none absolute start-0.5 top-1/2 block -translate-y-1/2 rounded-full bg-[var(--ui-card)] shadow-[var(--ui-shadow-sm)] transition-transform",
              size === "sm" ? "size-4" : "size-5",
              isChecked &&
                (size === "sm" ? "translate-x-4" : "translate-x-5"),
              disabled && "bg-[var(--ui-border)] shadow-none",
            )}
          />
        </span>

        {content !== undefined || description !== undefined ? (
          <span
            data-slot="switch-text"
            className={cn("min-w-0", stacked && "order-1 flex-1")}
          >
            {content !== undefined ? (
              <span data-slot="switch-label" className="block break-words font-medium">
                {content}
              </span>
            ) : null}
            {description !== undefined ? (
              <span
                data-slot="switch-description"
                className="mt-1 block text-sm font-normal text-[var(--ui-muted-foreground)]"
              >
                {description}
              </span>
            ) : null}
          </span>
        ) : null}
      </label>
    );
  },
);
Switch.displayName = "Switch";

export { switchVariants };
export type SwitchVariant = NonNullable<
  VariantProps<typeof switchVariants>["variant"]
>;
export type SwitchSize = NonNullable<VariantProps<typeof switchVariants>["size"]>;
