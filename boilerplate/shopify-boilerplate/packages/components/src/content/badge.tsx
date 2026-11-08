import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const badgeVariants = cva(
  "inline-flex max-w-full items-center justify-center gap-1.5 whitespace-normal break-words border font-semibold leading-none [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        soft: "border-transparent",
        solid: "border-transparent",
        outline: "border-current bg-transparent",
        count: "justify-center border-transparent tabular-nums",
      },
      tone: {
        neutral: "text-[var(--ui-foreground)]",
        info: "text-[var(--ui-info)]",
        success: "text-[var(--ui-success)]",
        warning: "text-[var(--ui-warning)]",
        danger: "text-[var(--ui-danger)]",
        sale: "text-[var(--ui-sale)]",
        rating: "text-[var(--ui-rating)]",
      },
      size: {
        xs: "min-h-4 min-w-4 px-1.5 py-0.5 text-[0.6875rem]",
        sm: "min-h-5 min-w-5 px-2 py-0.5 text-[var(--ui-font-size-xs)]",
        md: "min-h-6 min-w-6 px-2.5 py-1 text-[var(--ui-font-size-sm)]",
      },
      shape: {
        pill: "rounded-[var(--ui-radius-badge)]",
        square: "rounded-[var(--ui-radius-sm)]",
        circle: "min-w-0 rounded-[var(--ui-radius-full)] px-0",
      },
    },
    compoundVariants: [
      { variant: "soft", tone: "neutral", class: "bg-[var(--ui-muted)]" },
      { variant: "soft", tone: "info", class: "bg-[var(--ui-info-subtle)]" },
      { variant: "soft", tone: "success", class: "bg-[var(--ui-success-subtle)]" },
      { variant: "soft", tone: "warning", class: "bg-[var(--ui-warning-subtle)]" },
      { variant: "soft", tone: "danger", class: "bg-[var(--ui-danger-subtle)]" },
      { variant: "soft", tone: "sale", class: "bg-[var(--ui-sale-subtle)]" },
      { variant: "soft", tone: "rating", class: "bg-[var(--ui-rating-subtle)]" },
      {
        variant: "solid",
        tone: "neutral",
        class: "bg-[var(--ui-foreground)] text-[var(--ui-background)]",
      },
      {
        variant: "solid",
        tone: "info",
        class: "bg-[var(--ui-info)] text-[var(--ui-info-foreground)]",
      },
      {
        variant: "solid",
        tone: "success",
        class: "bg-[var(--ui-success)] text-[var(--ui-success-foreground)]",
      },
      {
        variant: "solid",
        tone: "warning",
        class: "bg-[var(--ui-warning)] text-[var(--ui-warning-foreground)]",
      },
      {
        variant: "solid",
        tone: "danger",
        class: "bg-[var(--ui-danger)] text-[var(--ui-danger-foreground)]",
      },
      {
        variant: "solid",
        tone: "sale",
        class: "bg-[var(--ui-sale)] text-[var(--ui-sale-foreground)]",
      },
      {
        variant: "solid",
        tone: "rating",
        class: "bg-[var(--ui-rating-ink)] text-[var(--ui-background)]",
      },
      {
        variant: "count",
        tone: "neutral",
        class: "bg-[var(--ui-foreground)] text-[var(--ui-background)]",
      },
      {
        variant: "count",
        tone: "info",
        class: "bg-[var(--ui-info)] text-[var(--ui-info-foreground)]",
      },
      {
        variant: "count",
        tone: "success",
        class: "bg-[var(--ui-success)] text-[var(--ui-success-foreground)]",
      },
      {
        variant: "count",
        tone: "warning",
        class: "bg-[var(--ui-warning)] text-[var(--ui-warning-foreground)]",
      },
      {
        variant: "count",
        tone: "danger",
        class: "bg-[var(--ui-danger)] text-[var(--ui-danger-foreground)]",
      },
      {
        variant: "count",
        tone: "sale",
        class: "bg-[var(--ui-sale)] text-[var(--ui-sale-foreground)]",
      },
      {
        variant: "count",
        tone: "rating",
        class: "bg-[var(--ui-rating)] text-[var(--ui-background)]",
      },
    ],
    defaultVariants: {
      variant: "soft",
      tone: "neutral",
      size: "md",
      shape: "pill",
    },
  },
);

export interface BadgeProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "children">,
    VariantProps<typeof badgeVariants> {
  children?: ReactNode;
  /** Decorative status dot. The label must repeat the meaning. */
  dot?: boolean;
  /** Optional leading icon, hidden from assistive technology. */
  icon?: ReactNode;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, tone, size, shape, dot = false, icon, children, ...props }, ref) => (
    <span
      ref={ref}
      data-slot="badge"
      data-variant={variant ?? "soft"}
      data-tone={tone ?? "neutral"}
      data-size={size ?? "md"}
      data-shape={shape ?? "pill"}
      className={cn(badgeVariants({ variant, tone, size, shape }), className)}
      {...props}
    >
      {dot ? (
        <span
          aria-hidden="true"
          data-slot="badge-dot"
          className="size-1.5 shrink-0 rounded-[var(--ui-radius-full)] bg-current"
        />
      ) : null}
      {icon ? (
        <span
          aria-hidden="true"
          data-slot="badge-icon"
          className="inline-flex shrink-0 items-center [&_svg]:size-[1em]"
        >
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  ),
);
Badge.displayName = "Badge";

export { badgeVariants };
