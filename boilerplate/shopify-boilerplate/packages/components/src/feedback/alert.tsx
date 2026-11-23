import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { X } from "../icons";
import { cn } from "../lib/cn";

const alertVariants = cva(
  "relative flex w-full items-start gap-3 rounded-[var(--ui-radius-md)] p-4 text-[var(--ui-font-size-sm)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        soft: "border border-transparent",
        outline: "border border-current bg-[var(--ui-card)]",
        rail: "border-l-4 border-l-current bg-[var(--ui-card)]",
        banner:
          "justify-center rounded-none border-x-0 border-y border-current bg-[var(--ui-card)] text-center sm:items-center",
      },
      tone: {
        neutral: "text-[var(--ui-foreground)]",
        info: "text-[var(--ui-info)]",
        success: "text-[var(--ui-success)]",
        warning: "text-[var(--ui-warning)]",
        danger: "text-[var(--ui-danger)]",
        sale: "text-[var(--ui-sale)]",
      },
    },
    compoundVariants: [
      { variant: "soft", tone: "neutral", class: "bg-[var(--ui-muted)]" },
      { variant: "soft", tone: "info", class: "bg-[var(--ui-info-subtle)]" },
      { variant: "soft", tone: "success", class: "bg-[var(--ui-success-subtle)]" },
      { variant: "soft", tone: "warning", class: "bg-[var(--ui-warning-subtle)]" },
      { variant: "soft", tone: "danger", class: "bg-[var(--ui-danger-subtle)]" },
      { variant: "soft", tone: "sale", class: "bg-[var(--ui-sale-subtle)]" },
    ],
    defaultVariants: { variant: "soft", tone: "info" },
  },
);

export interface AlertProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof alertVariants> {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  dismissible?: boolean;
  dismissLabel?: string;
  onDismiss?: () => void;
}

export const Alert = forwardRef<HTMLDivElement, AlertProps>(
  (
    {
      className,
      variant,
      tone,
      title,
      description,
      icon,
      action,
      dismissible = false,
      dismissLabel = "Dismiss",
      onDismiss,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedTone = tone ?? "info";
    const liveRole = resolvedTone === "danger" ? "alert" : "status";

    return (
      <div
        ref={ref}
        data-slot="alert"
        data-variant={variant ?? "soft"}
        data-tone={resolvedTone}
        data-dismissible={dismissible ? "true" : undefined}
        className={cn(alertVariants({ variant, tone }), className)}
        {...props}
      >
        {icon ? (
          <span
            aria-hidden="true"
            data-slot="alert-icon"
            className="mt-0.5 inline-flex shrink-0 items-center [&_svg]:size-5"
          >
            {icon}
          </span>
        ) : null}

        <div
          data-slot="alert-body"
          role={liveRole}
          aria-live={liveRole === "alert" ? "assertive" : "polite"}
          aria-atomic="true"
          className="min-w-0 flex-1 space-y-1"
        >
          {title ? (
            <div
              data-slot="alert-title"
              className="text-[var(--ui-font-size-md)] font-semibold leading-snug"
            >
              {title}
            </div>
          ) : null}
          {description ? (
            <div data-slot="alert-description" className="leading-relaxed">
              {description}
            </div>
          ) : null}
          {children}
          {action ? (
            <div data-slot="alert-actions" className="mt-2 flex flex-wrap items-center gap-2">
              {action}
            </div>
          ) : null}
        </div>

        {dismissible ? (
          <button
            type="button"
            aria-label={dismissLabel}
            data-slot="alert-close"
            onClick={onDismiss}
            className="ui-focus-ring -m-1 inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--ui-radius-sm)] text-current transition-colors hover:bg-[var(--ui-muted)]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    );
  },
);
Alert.displayName = "Alert";

export { alertVariants };
