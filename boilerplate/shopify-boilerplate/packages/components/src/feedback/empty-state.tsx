import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Search } from "../icons";
import { cn } from "../lib/cn";

const emptyStateVariants = cva("min-w-0 [overflow-wrap:anywhere]", {
  variants: {
    variant: {
      plain: "flex flex-col items-center gap-3 px-4 py-12 text-center",
      panel:
        "flex flex-col items-center gap-3 rounded-[var(--ui-radius-lg)] border border-dashed border-[var(--ui-border)] px-4 py-12 text-center",
      inline: "flex flex-row items-start gap-3 p-4 text-left",
      search: "flex flex-col items-center gap-3 px-4 py-16 text-center",
    },
  },
  defaultVariants: { variant: "plain" },
});

export interface EmptyStateProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof emptyStateVariants> {
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Heading element used for the title. */
  titleAs?: "h2" | "h3" | "h4" | "p";
}

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  (
    {
      className,
      variant,
      icon,
      title,
      description,
      actions,
      titleAs,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedVariant = variant ?? "plain";
    const isInline = resolvedVariant === "inline";
    const headingAs = titleAs ?? (resolvedVariant === "search" ? "h2" : "h3");
    const resolvedIcon =
      icon === undefined && resolvedVariant === "search" ? (
        <Search aria-hidden="true" />
      ) : (
        icon
      );

    return (
      <div
        ref={ref}
        data-slot="empty-state"
        data-variant={resolvedVariant}
        className={cn(emptyStateVariants({ variant }), className)}
        {...props}
      >
        {resolvedIcon !== undefined && resolvedIcon !== null ? (
          <div
            aria-hidden="true"
            data-slot="empty-state-icon"
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-[var(--ui-radius-full)] bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
              isInline
                ? "size-9 [&_svg]:size-4"
                : resolvedVariant === "search"
                  ? "size-10 [&_svg]:size-5"
                  : "size-12 [&_svg]:size-6",
            )}
          >
            {resolvedIcon}
          </div>
        ) : null}

        <div
          data-slot="empty-state-body"
          className={cn(
            "flex min-w-0 flex-col gap-1.5",
            isInline ? "flex-1 items-start" : "items-center",
          )}
        >
          {title ? (
            createElement(
              headingAs as ElementType,
              {
                "data-slot": "empty-state-title",
                className: cn(
                  "font-semibold text-[var(--ui-foreground)]",
                  isInline
                    ? "text-[var(--ui-font-size-md)]"
                    : "text-[var(--ui-font-size-lg)]",
                ),
              },
              title,
            )
          ) : null}

          {description ? (
            <p
              data-slot="empty-state-description"
              className={cn(
                "m-0 text-[var(--ui-font-size-sm)] leading-relaxed text-[var(--ui-muted-foreground)]",
                isInline ? "max-w-none" : "max-w-xl",
                resolvedVariant === "search" && "max-w-2xl",
              )}
            >
              {description}
            </p>
          ) : null}

          {children}

          {actions ? (
            <div
              data-slot="empty-state-actions"
              className={cn(
                "mt-2 flex flex-wrap items-center gap-3",
                isInline ? "justify-start" : "justify-center",
              )}
            >
              {actions}
            </div>
          ) : null}
        </div>
      </div>
    );
  },
);
EmptyState.displayName = "EmptyState";

export { emptyStateVariants };
