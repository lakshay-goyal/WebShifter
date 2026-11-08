import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

const textInputVariants = cva(
  "w-full min-w-0 rounded-[var(--ui-radius-input)] text-[var(--ui-foreground)] shadow-[inset_0_1px_2px_color-mix(in_srgb,var(--ui-foreground)_4%,transparent)] transition-[color,background-color,border-color,box-shadow] placeholder:text-[color-mix(in_oklab,var(--ui-muted-foreground)_80%,transparent)] focus-visible:border-[var(--ui-primary)] focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ui-primary)_16%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none read-only:bg-[var(--ui-subtle)]",
  {
    variants: {
      variant: {
        outline:
          "border border-[var(--ui-input)] bg-[var(--ui-card)]",
        filled:
          "border border-transparent bg-[var(--ui-muted)] shadow-none",
        underline:
          "rounded-none border-0 border-b border-[var(--ui-input)] bg-transparent shadow-none",
      },
      size: {
        sm: "min-h-10 px-3 py-2 text-sm",
        md: "min-h-[var(--ui-control-height-md)] px-4 py-3 text-base",
        lg: "min-h-[var(--ui-control-height-lg)] px-5 py-3.5 text-lg",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size">,
    VariantProps<typeof textInputVariants> {
  invalid?: boolean;
  success?: boolean;
  /** Decorative icon rendered at the inline start. */
  startIcon?: ReactNode;
  /** Decorative icon rendered at the inline end when no action is present. */
  endIcon?: ReactNode;
  /** Interactive control (clear, apply…) fused to the trailing edge. */
  endAction?: ReactNode;
  /** Paint the shared surface on a containing group so an attached action fuses to the field. */
  attached?: boolean;
  wrapperClassName?: string;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  (
    {
      className,
      wrapperClassName,
      variant,
      size,
      invalid = false,
      success = false,
      startIcon,
      endIcon,
      endAction,
      attached = false,
      disabled,
      readOnly,
      type = "text",
      ...props
    },
    ref,
  ) => {
    const state = invalid ? "invalid" : success ? "success" : disabled ? "disabled" : "default";
    const hasTrailing = Boolean(endAction ?? endIcon);

    const groupSurface = cn(
      attached && "flex items-center overflow-hidden",
      attached &&
        (variant === "filled"
          ? "border border-transparent bg-[var(--ui-muted)]"
          : variant === "underline"
            ? "rounded-none border-0 border-b border-[var(--ui-input)] bg-transparent"
            : "border border-[var(--ui-input)] bg-[var(--ui-card)]"),
      attached &&
        (invalid
          ? "border-[var(--ui-danger)]"
          : success
            ? "border-[var(--ui-success)]"
            : "focus-within:border-[var(--ui-primary)]"),
      attached &&
        "rounded-[var(--ui-radius-input)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ui-ring)]",
    );
    return (
      <div
        data-slot="text-input"
        data-variant={variant ?? "outline"}
        data-size={size ?? "md"}
        data-state={state}
        data-readonly={readOnly || undefined}
        data-attached={attached || undefined}
        className={cn("relative min-w-0", groupSurface, wrapperClassName)}
      >
        {startIcon ? (
          <span
            data-slot="text-input-start-icon"
            className="pointer-events-none absolute start-3 top-1/2 inline-flex -translate-y-1/2 items-center justify-center text-[var(--ui-muted-foreground)] [&_svg]:size-5"
          >
            {startIcon}
          </span>
        ) : null}

        <input
          ref={ref}
          type={type}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={invalid || undefined}
          data-slot="text-input-field"
          className={cn(
            textInputVariants({ variant, size }),
            variant === "underline" && "px-0",
            startIcon && "ps-10",
            hasTrailing && "pe-12",
            attached &&
              "flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:outline-none",
            invalid &&
              "border-[var(--ui-danger)] focus-visible:border-[var(--ui-danger)]",
            success &&
              "border-[var(--ui-success)] focus-visible:border-[var(--ui-success)]",
            className,
          )}
          {...props}
        />

        {endAction ? (
          <span
            data-slot="text-input-action"
            className="absolute end-1 top-1/2 inline-flex -translate-y-1/2 items-center justify-center"
          >
            {endAction}
          </span>
        ) : endIcon ? (
          <span
            data-slot="text-input-end-icon"
            className="pointer-events-none absolute end-3 top-1/2 inline-flex -translate-y-1/2 items-center justify-center text-[var(--ui-muted-foreground)] [&_svg]:size-5"
          >
            {endIcon}
          </span>
        ) : null}
      </div>
    );
  },
);
TextInput.displayName = "TextInput";

export { textInputVariants };
export type TextInputVariant = NonNullable<
  VariantProps<typeof textInputVariants>["variant"]
>;
export type TextInputSize = NonNullable<
  VariantProps<typeof textInputVariants>["size"]
>;
