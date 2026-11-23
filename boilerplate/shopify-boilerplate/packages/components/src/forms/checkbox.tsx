import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useEffect,
  useRef,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Check, Minus } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const checkboxVariants = cva(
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

export interface CheckboxProps
  extends Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "size" | "type" | "checked" | "defaultChecked" | "onChange"
    >,
    VariantProps<typeof checkboxVariants> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  /** Partial selection. Set as a DOM property in an effect, never an attribute. */
  indeterminate?: boolean;
  invalid?: boolean;
  label?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      variant,
      size = "md",
      checked,
      defaultChecked,
      onCheckedChange,
      onChange,
      indeterminate = false,
      invalid = false,
      label,
      description,
      children,
      disabled,
      ...props
    },
    forwardedRef,
  ) => {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const [isChecked, setChecked] = useControllableState<boolean>({
      prop: checked,
      defaultProp: defaultChecked ?? false,
      onChange: onCheckedChange,
    });

    useEffect(() => {
      if (innerRef.current) {
        innerRef.current.indeterminate = indeterminate;
      }
    }, [indeterminate]);

    const content = label ?? children;
    const active = isChecked || indeterminate;

    return (
      <label
        data-slot="checkbox"
        data-variant={variant ?? "plain"}
        data-size={size}
        data-state={
          indeterminate ? "indeterminate" : isChecked ? "checked" : "unchecked"
        }
        data-invalid={invalid || undefined}
        className={cn(
          checkboxVariants({ variant, size }),
          disabled && "cursor-not-allowed text-[var(--ui-muted-foreground)]",
          !disabled && variant === "tile" && "hover:border-[var(--ui-border-strong)]",
          isChecked &&
            variant !== "plain" &&
            "bg-[var(--ui-accent)] border-[var(--ui-primary)]",
          isChecked && variant === "tile" && "border-[var(--ui-primary)]",
          invalid && "border-[var(--ui-danger)]",
          className,
        )}
      >
        <input
          ref={(node) => {
            innerRef.current = node;
            if (typeof forwardedRef === "function") {
              forwardedRef(node);
            } else if (forwardedRef) {
              forwardedRef.current = node;
            }
          }}
          type="checkbox"
          checked={isChecked}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          data-slot="checkbox-input"
          className="peer sr-only"
          onChange={(event) => {
            setChecked(event.target.checked);
            onChange?.(event);
          }}
          {...props}
        />

        <span
          data-slot="checkbox-indicator"
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid shrink-0 place-items-center rounded-[var(--ui-radius-sm)] border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--ui-ring)]",
            size === "sm" ? "size-4" : "size-5",
            active
              ? "border-[var(--ui-primary)] bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]"
              : "border-[var(--ui-border-strong)] bg-[var(--ui-card)]",
            invalid && !active && "border-[var(--ui-danger)]",
            disabled && "opacity-55",
          )}
        >
          {indeterminate ? (
            <Minus className={size === "sm" ? "size-3" : "size-3.5"} />
          ) : isChecked ? (
            <Check className={size === "sm" ? "size-3" : "size-3.5"} />
          ) : null}
        </span>

        {content !== undefined || description !== undefined ? (
          <span data-slot="checkbox-text" className="min-w-0">
            {content !== undefined ? (
              <span data-slot="checkbox-label" className="block break-words">
                {content}
              </span>
            ) : null}
            {description !== undefined ? (
              <span
                data-slot="checkbox-description"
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
Checkbox.displayName = "Checkbox";

export { checkboxVariants };
export type CheckboxVariant = NonNullable<
  VariantProps<typeof checkboxVariants>["variant"]
>;
export type CheckboxSize = NonNullable<
  VariantProps<typeof checkboxVariants>["size"]
>;
