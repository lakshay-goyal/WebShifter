import { cva } from "class-variance-authority";
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

function ExternalIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M14 4h6v6M20 4 10 14" />
      <path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

const linkVariants = cva(
  "inline rounded-sm transition-colors [overflow-wrap:anywhere] ui-focus-ring",
  {
    variants: {
      variant: {
        inline:
          "text-[var(--ui-primary)] underline decoration-current underline-offset-[0.2em] visited:text-[color-mix(in_oklab,var(--ui-primary)_72%,var(--ui-foreground))] hover:text-[var(--ui-primary-hover)]",
        navigation:
          "font-medium text-[var(--ui-foreground)] no-underline hover:text-[var(--ui-primary-hover)] hover:underline data-[current=true]:font-semibold data-[current=true]:underline",
        subtle:
          "text-sm text-[var(--ui-muted-foreground)] underline decoration-[color-mix(in_oklab,var(--ui-muted-foreground)_50%,transparent)] hover:text-[var(--ui-foreground)]",
        cta: "inline-flex items-center gap-1 font-semibold text-[var(--ui-primary)] no-underline hover:text-[var(--ui-primary-hover)] hover:underline",
        muted:
          "text-[var(--ui-muted-foreground)] underline decoration-[color-mix(in_oklab,var(--ui-muted-foreground)_45%,transparent)] hover:text-[var(--ui-foreground)]",
      },
      size: {
        sm: "text-sm",
        md: "",
      },
      tone: {
        default: "",
        sale: "text-[var(--ui-sale)] visited:text-[var(--ui-sale)] decoration-[var(--ui-sale)] hover:text-[color-mix(in_oklab,var(--ui-sale)_82%,var(--ui-foreground))]",
      },
    },
    defaultVariants: { variant: "inline", size: "md", tone: "default" },
  },
);

export type LinkVariant = "inline" | "navigation" | "subtle" | "cta" | "muted";
export type LinkSize = "sm" | "md" | "small" | "medium";
export type LinkTone = "default" | "sale";

type CanonicalSize = Exclude<LinkSize, "small" | "medium">;

function normalizeSize(size: LinkSize | null | undefined): CanonicalSize {
  if (size === "small") return "sm";
  if (size === "medium") return "md";
  return size ?? "md";
}

export interface LinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "color"> {
  /** Real destination; use the button component for actions. */
  href: string;
  variant?: LinkVariant;
  size?: LinkSize;
  tone?: LinkTone;
  /** Marks the active destination with `aria-current="page"`. */
  current?: boolean;
  /** Action-style anchors only: keeps the control non-navigating and out of tab order. */
  disabled?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  /** Adds a decorative external-link glyph and a screen-reader hint. */
  external?: boolean;
  externalLabel?: string;
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(
  (
    {
      className,
      href,
      variant = "inline",
      size,
      tone = "default",
      current = false,
      disabled = false,
      startIcon,
      endIcon,
      external = false,
      externalLabel = "external link",
      onClick,
      tabIndex,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedSize = normalizeSize(size);

    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (disabled) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    };

    return (
      <a
        ref={ref}
        href={href}
        data-slot="link"
        data-variant={variant}
        data-size={resolvedSize}
        data-tone={tone}
        data-current={current ? "true" : undefined}
        data-state={disabled ? "disabled" : current ? "current" : "default"}
        aria-current={current ? "page" : undefined}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : tabIndex}
        onClick={handleClick}
        className={cn(
          linkVariants({ variant, size: resolvedSize, tone }),
          disabled && "cursor-not-allowed opacity-55 no-underline",
          className,
        )}
        {...props}
      >
        {startIcon ? (
          <span data-slot="link-icon-start" className="mr-1 inline-flex" aria-hidden="true">
            {startIcon}
          </span>
        ) : null}
        <span data-slot="link-label">{children}</span>
        {endIcon || external ? (
          <span data-slot="link-icon-end" className="ml-1 inline-flex" aria-hidden="true">
            {endIcon}
            {external ? <ExternalIcon className="h-[1em] w-[1em]" /> : null}
          </span>
        ) : null}
        {external ? <span className="sr-only"> ({externalLabel})</span> : null}
      </a>
    );
  },
);
Link.displayName = "Link";

export { linkVariants };
