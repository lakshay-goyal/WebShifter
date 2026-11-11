import { cva } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { Check, Loader } from "../icons";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-[var(--ui-button-gap,0.5rem)] whitespace-normal rounded-[var(--ui-radius-button)] [font-weight:var(--ui-button-font-weight,var(--ui-font-weight-semibold))] shadow-[var(--ui-shadow-sm)] transition-colors [overflow-wrap:anywhere] ui-focus-ring disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] hover:bg-[var(--ui-primary-hover)] active:bg-[var(--ui-primary-active)]",
        secondary:
          "border border-[var(--ui-border-strong)] bg-[var(--ui-card)] text-[var(--ui-foreground)] hover:border-[var(--ui-foreground)] hover:bg-[var(--ui-muted)]",
        soft: "bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)] shadow-none hover:bg-[var(--ui-accent-hover)]",
        outline:
          "border border-[var(--ui-border-strong)] bg-transparent text-[var(--ui-foreground)] shadow-none hover:border-[var(--ui-foreground)] hover:bg-[var(--ui-muted)]",
        ghost:
          "bg-transparent text-[var(--ui-foreground)] shadow-none hover:bg-[var(--ui-muted)]",
        link: "bg-transparent text-[var(--ui-primary)] shadow-none underline-offset-4 hover:text-[var(--ui-primary-hover)] hover:underline",
        express:
          "bg-[var(--ui-express)] text-[var(--ui-express-foreground)] hover:bg-[var(--ui-express-hover)]",
        sale: "bg-[var(--ui-sale)] text-[var(--ui-sale-foreground)] hover:bg-[color-mix(in_oklab,var(--ui-sale)_88%,black)]",
        danger:
          "bg-[var(--ui-danger)] text-[var(--ui-danger-foreground)] hover:bg-[color-mix(in_oklab,var(--ui-danger)_88%,black)]",
      },
      size: {
        xs: "min-h-[var(--ui-button-height,var(--ui-control-height-xs))] px-[var(--ui-button-padding-x,var(--ui-button-padding-x-xs,0.625rem))] py-[var(--ui-button-padding-y,var(--ui-button-padding-y-xs,0.25rem))] text-[length:var(--ui-button-font-size,var(--ui-font-size-xs))] shadow-none",
        sm: "min-h-[var(--ui-button-height,var(--ui-control-height-sm))] px-[var(--ui-button-padding-x,var(--ui-button-padding-x-sm,0.75rem))] py-[var(--ui-button-padding-y,var(--ui-button-padding-y-sm,0.375rem))] text-[length:var(--ui-button-font-size,var(--ui-font-size-sm))] [@media(pointer:coarse)]:min-h-[max(2.75rem,var(--ui-button-height,var(--ui-control-height-sm)))]",
        md: "min-h-[var(--ui-button-height,var(--ui-control-height-md))] px-[var(--ui-button-padding-x,var(--ui-button-padding-x-md,1rem))] py-[var(--ui-button-padding-y,var(--ui-button-padding-y-md,0.625rem))] text-[length:var(--ui-button-font-size,var(--ui-font-size-sm))]",
        lg: "min-h-[var(--ui-button-height,var(--ui-control-height-lg))] px-[var(--ui-button-padding-x,var(--ui-button-padding-x-lg,1.25rem))] py-[var(--ui-button-padding-y,var(--ui-button-padding-y-lg,0.75rem))] text-[length:var(--ui-button-font-size,var(--ui-font-size-md))]",
        xl: "min-h-[var(--ui-button-height,var(--ui-control-height-xl))] px-[var(--ui-button-padding-x,var(--ui-button-padding-x-xl,1.5rem))] py-[var(--ui-button-padding-y,var(--ui-button-padding-y-xl,1rem))] text-[length:var(--ui-button-font-size,var(--ui-font-size-lg))]",
      },
      shape: {
        default: "",
        pill: "rounded-[var(--ui-radius-full)]",
        square: "rounded-[var(--ui-radius-sm)]",
      },
      block: {
        true: "w-full",
      },
      iconOnly: {
        true: "aspect-square px-0 py-0",
      },
      icon: {
        none: "",
        "inline-start": "pl-3",
        "inline-end": "pr-3",
      },
      state: {
        default: "",
        success:
          "bg-[var(--ui-success)] text-[var(--ui-success-foreground)] hover:bg-[var(--ui-success)]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      shape: "default",
      icon: "none",
      state: "default",
    },
    compoundVariants: [
      {
        variant: "link",
        class: "min-h-0 p-0 no-underline hover:underline",
      },
    ],
  },
);

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "soft"
  | "outline"
  | "ghost"
  | "link"
  | "express"
  | "sale"
  | "danger"
  | "default"
  | "destructive";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl" | "small" | "medium" | "large";
export type ButtonShape = "default" | "pill" | "square";
export type ButtonIconPosition = "none" | "inline-start" | "inline-end";
export type ButtonState = "default" | "success";

type CanonicalVariant = Exclude<ButtonVariant, "default" | "destructive">;
type CanonicalSize = Exclude<ButtonSize, "small" | "medium" | "large">;

function normalizeVariant(variant: ButtonVariant | null | undefined): CanonicalVariant {
  if (variant === "default") return "primary";
  if (variant === "destructive") return "danger";
  return variant ?? "primary";
}

function normalizeSize(size: ButtonSize | null | undefined): CanonicalSize {
  if (size === "small") return "sm";
  if (size === "medium") return "md";
  if (size === "large") return "lg";
  return size ?? "md";
}

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  /** Stretch the control to the inline size of its container. */
  block?: boolean;
  /** Square padding. Provide an accessible name through `aria-label`. */
  iconOnly?: boolean;
  loading?: boolean;
  /** Nudges one-sided padding when a decorative icon sits on that side. */
  icon?: ButtonIconPosition;
  state?: ButtonState;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  /** Visually hidden, politely announced text while `loading` is true. */
  loadingLabel?: string;
  /** Short confirmation shown in place of the label while `state="success"`. */
  successLabel?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      shape,
      block,
      iconOnly,
      loading = false,
      icon = "none",
      state = "default",
      startIcon,
      endIcon,
      loadingLabel,
      successLabel,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedVariant = normalizeVariant(variant);
    const resolvedSize = normalizeSize(size);
    const isSuccess = state === "success";
    const isBusy = loading;

    return (
      <button
        ref={ref}
        type={type}
        data-slot="button"
        data-variant={resolvedVariant}
        data-size={resolvedSize}
        data-shape={shape ?? "default"}
        data-state={isSuccess ? "success" : "default"}
        data-block={block ? "true" : undefined}
        data-icon-only={iconOnly ? "true" : undefined}
        data-loading={isBusy ? "true" : undefined}
        aria-busy={isBusy || undefined}
        disabled={disabled || isBusy}
        className={cn(
          buttonVariants({
            variant: resolvedVariant,
            size: resolvedSize,
            shape,
            block,
            iconOnly,
            icon: iconOnly ? "none" : icon,
            state: isSuccess ? "success" : "default",
          }),
          className,
        )}
        {...props}
      >
        {isBusy ? (
          <Loader data-slot="button-spinner" className="ui-spin h-4 w-4 shrink-0" />
        ) : null}
        {!isBusy && !isSuccess && startIcon ? (
          <span data-slot="button-icon-start" className="inline-flex shrink-0" aria-hidden="true">
            {startIcon}
          </span>
        ) : null}
        {isSuccess ? (
          <span data-slot="button-success" className="inline-flex items-center gap-1.5">
            <Check className="h-4 w-4 shrink-0" />
            <span data-slot="button-success-label">{successLabel ?? children}</span>
          </span>
        ) : (
          <span data-slot="button-label" className="min-w-0">
            {children}
          </span>
        )}
        {!isBusy && !isSuccess && endIcon ? (
          <span data-slot="button-icon-end" className="inline-flex shrink-0" aria-hidden="true">
            {endIcon}
          </span>
        ) : null}
        {isBusy && loadingLabel ? (
          <span data-slot="button-loading-label" role="status" className="sr-only">
            {loadingLabel}
          </span>
        ) : null}
      </button>
    );
  },
);
Button.displayName = "Button";

export type ButtonGroupDirection = "row" | "stack";

export interface ButtonGroupProps extends HTMLAttributes<HTMLDivElement> {
  direction?: ButtonGroupDirection;
  /** Fuse the buttons into a single segmented control. */
  attached?: boolean;
}

export const ButtonGroup = forwardRef<HTMLDivElement, ButtonGroupProps>(
  ({ className, direction = "row", attached = false, children, ...props }, ref) => (
    <div
      ref={ref}
      role="group"
      data-slot="button-group"
      data-direction={direction}
      data-attached={attached ? "true" : undefined}
      className={cn(
        "flex",
        direction === "stack" ? "flex-col" : "flex-row flex-wrap items-center",
        attached ? "flex-nowrap" : "",
        attached && direction === "row"
          ? "gap-0 [&>*]:rounded-none [&>*:first-child]:rounded-l-[var(--ui-radius-button)] [&>*:last-child]:rounded-r-[var(--ui-radius-button)]"
          : "",
        attached && direction === "stack"
          ? "gap-0 [&>*]:rounded-none [&>*:first-child]:rounded-t-[var(--ui-radius-button)] [&>*:last-child]:rounded-b-[var(--ui-radius-button)]"
          : "",
        !attached && direction === "row" ? "gap-2" : "",
        !attached && direction === "stack" ? "gap-2" : "",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  ),
);
ButtonGroup.displayName = "ButtonGroup";

export { buttonVariants };
