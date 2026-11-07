import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Loader } from "../icons";

const iconButtonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center transition-colors ui-focus-ring [aria-pressed=true]:border-transparent [aria-pressed=true]:bg-[var(--ui-primary)] [aria-pressed=true]:text-[var(--ui-primary-foreground)] disabled:pointer-events-none disabled:opacity-50 [aria-busy=true]:cursor-progress",
  {
    variants: {
      variant: {
        solid:
          "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] hover:bg-[var(--ui-primary-hover)] active:bg-[var(--ui-primary-active)]",
        soft: "bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)] hover:bg-[var(--ui-accent-hover)]",
        outline:
          "border border-[var(--ui-border)] bg-transparent text-[var(--ui-foreground)] hover:bg-[var(--ui-muted)]",
        quiet:
          "bg-transparent text-[var(--ui-muted-foreground)] hover:bg-[var(--ui-muted)] hover:text-[var(--ui-foreground)]",
        contrast:
          "bg-[var(--ui-overlay)] text-[var(--ui-primary-foreground)] hover:bg-[color-mix(in_oklab,var(--ui-overlay)_85%,black)]",
        floating:
          "border border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)] shadow-[var(--ui-shadow-md)] hover:bg-[var(--ui-muted)]",
        danger:
          "bg-[var(--ui-danger)] text-[var(--ui-danger-foreground)] hover:bg-[color-mix(in_oklab,var(--ui-danger)_88%,black)]",
      },
      size: {
        xs: "h-[var(--ui-control-height-xs)] w-[var(--ui-control-height-xs)]",
        sm: "h-[var(--ui-control-height-sm)] w-[var(--ui-control-height-sm)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11",
        md: "h-[var(--ui-control-height-md)] w-[var(--ui-control-height-md)]",
        lg: "h-[var(--ui-control-height-lg)] w-[var(--ui-control-height-lg)]",
      },
      shape: {
        square: "rounded-[var(--ui-radius-button)]",
        circle: "rounded-[var(--ui-radius-full)]",
      },
      iconSize: {
        xs: "[&>svg]:h-4 [&>svg]:w-4",
        sm: "[&>svg]:h-4 [&>svg]:w-4",
        md: "[&>svg]:h-5 [&>svg]:w-5",
        lg: "[&>svg]:h-5 [&>svg]:w-5",
      },
    },
    defaultVariants: {
      variant: "solid",
      size: "md",
      shape: "square",
      iconSize: "md",
    },
  },
);

export type IconButtonVariant =
  | "solid"
  | "soft"
  | "outline"
  | "quiet"
  | "contrast"
  | "floating"
  | "danger";
export type IconButtonSize = "xs" | "sm" | "md" | "lg" | "small" | "large";
export type IconButtonShape = "square" | "circle";

type CanonicalSize = Exclude<IconButtonSize, "small" | "large">;

function normalizeSize(size: IconButtonSize | null | undefined): CanonicalSize {
  if (size === "small") return "sm";
  if (size === "large") return "lg";
  return size ?? "md";
}

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color" | "children"> {
  /** Required accessible name. Name the action, not the glyph. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: IconButtonShape;
  loading?: boolean;
  /** Sighted hint that repeats (never replaces) the accessible name. */
  tooltip?: string;
  /** Decorative count bubble. Repeat the count inside `label`. */
  badge?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      className,
      label,
      variant = "solid",
      size,
      shape = "square",
      loading = false,
      tooltip,
      badge,
      icon,
      children,
      disabled,
      type = "button",
      onClick,
      ...props
    },
    ref,
  ) => {
    const resolvedSize = normalizeSize(size);
    const generatedId = useId();
    const tooltipId = tooltip ? `${generatedId}-tooltip` : undefined;
    const glyph = icon ?? children;

    return (
      <span data-slot="icon-button-wrap" className="group relative inline-flex">
        <button
          ref={ref}
          type={type}
          data-slot="icon-button"
          data-variant={variant}
          data-size={resolvedSize}
          data-shape={shape}
          data-state={loading ? "loading" : disabled ? "disabled" : "default"}
          aria-label={label}
          aria-busy={loading || undefined}
          aria-describedby={tooltipId}
          disabled={disabled || loading}
          className={cn(
            iconButtonVariants({
              variant,
              size: resolvedSize,
              shape,
              iconSize: resolvedSize,
            }),
            className,
          )}
          onClick={onClick}
          {...props}
        >
          <span data-slot="icon-button-icon" className="inline-flex items-center justify-center">
            {loading ? <Loader className="ui-spin h-4 w-4" /> : glyph}
          </span>
        </button>
        {badge ? (
          <span
            data-slot="icon-button-badge"
            aria-hidden="true"
            className="pointer-events-none absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-[var(--ui-radius-full)] bg-[var(--ui-sale)] px-1 text-[0.625rem] font-semibold leading-none text-[var(--ui-sale-foreground)]"
          >
            {badge}
          </span>
        ) : null}
        {tooltip ? (
          <span
            id={tooltipId}
            role="tooltip"
            data-slot="icon-button-tooltip"
            className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[var(--ui-radius-sm)] border border-[var(--ui-border)] bg-[var(--ui-popover)] px-2 py-1 text-xs text-[var(--ui-popover-foreground)] opacity-0 shadow-[var(--ui-shadow-sm)] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            {tooltip}
          </span>
        ) : null}
      </span>
    );
  },
);
IconButton.displayName = "IconButton";

export { iconButtonVariants };
