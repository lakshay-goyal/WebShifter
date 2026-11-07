import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "../icons";
import { cn } from "../lib/cn";

export const breadcrumbsVariants = cva(
  "min-w-0 text-sm text-[var(--ui-muted-foreground)]",
  {
    variants: {
      variant: {
        plain: "",
        soft: "rounded-[var(--ui-radius-button)] bg-[var(--ui-muted)] px-3 py-2",
        bordered:
          "rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] px-3 py-2",
      },
      separator: {
        chevron: "",
        slash: "",
        dot: "",
      },
      collapse: {
        none: "",
        mobile: "",
      },
    },
    defaultVariants: { variant: "plain", separator: "chevron", collapse: "none" },
  },
);

export type BreadcrumbsVariant = NonNullable<
  VariantProps<typeof breadcrumbsVariants>["variant"]
>;
export type BreadcrumbsSeparator = NonNullable<
  VariantProps<typeof breadcrumbsVariants>["separator"]
>;
export type BreadcrumbsCollapse = NonNullable<
  VariantProps<typeof breadcrumbsVariants>["collapse"]
>;

export interface BreadcrumbItem {
  label: ReactNode;
  href?: string;
  current?: boolean;
}

export interface BreadcrumbsProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  variant?: BreadcrumbsVariant;
  separator?: BreadcrumbsSeparator;
  collapse?: BreadcrumbsCollapse;
  truncate?: boolean;
  items?: BreadcrumbItem[];
  /** Custom list items when a data array is not convenient. */
  children?: ReactNode;
  backLabel?: ReactNode;
}

export const Breadcrumbs = forwardRef<HTMLElement, BreadcrumbsProps>(
  (
    {
      variant = "plain",
      separator = "chevron",
      collapse = "none",
      truncate = false,
      items,
      children,
      backLabel,
      className,
      ...props
    },
    ref,
  ) => {
    const trail = items ?? [];
    const ariaLabel = props["aria-label"] ?? "Breadcrumb";
    const explicitCurrent = trail.findIndex((item) => item.current);
    const currentIndex = explicitCurrent >= 0 ? explicitCurrent : trail.length - 1;
    const parent = findParent(trail, currentIndex);
    const canCollapse = collapse === "mobile" && Boolean(parent?.href);

    return (
      <nav
        ref={ref}
        data-slot="breadcrumbs"
        data-variant={variant}
        data-separator={separator}
        data-collapse={collapse}
        {...props}
        aria-label={ariaLabel}
        className={cn(breadcrumbsVariants({ variant, separator, collapse }), className)}
      >
        <ol
          data-slot="breadcrumbs-list"
          className={cn(
            "m-0 flex min-w-0 list-none flex-wrap items-center gap-2 p-0",
            canCollapse ? "max-[47.99rem]:hidden" : undefined,
          )}
        >
          {trail.length > 0
            ? trail.map((item, index) => {
                const isCurrent = index === currentIndex;
                const content = (
                  <span
                    data-slot="breadcrumbs-label"
                    className={cn(
                      "min-w-0 [overflow-wrap:anywhere]",
                      truncate && !isCurrent
                        ? "ui-truncate max-w-[min(12rem,100%)]"
                        : undefined,
                    )}
                  >
                    {item.label}
                  </span>
                );

                return (
                  <li
                    key={`${index}-${typeof item.label === "string" ? item.label : "crumb"}`}
                    data-slot="breadcrumbs-item"
                    aria-current={isCurrent ? "page" : undefined}
                    className="inline-flex min-w-0 items-center gap-2 text-[var(--ui-muted-foreground)] [&[aria-current=page]]:font-medium [&[aria-current=page]]:text-[var(--ui-card-foreground)]"
                  >
                    {index > 0 ? <Separator separator={separator} /> : null}
                    {item.href && !isCurrent ? (
                      <a
                        href={item.href}
                        data-slot="breadcrumbs-link"
                        className="rounded-[var(--ui-radius-sm)] text-[var(--ui-muted-foreground)] underline-offset-[0.2em] transition-colors ui-focus-ring hover:text-[var(--ui-card-foreground)] hover:underline"
                      >
                        {content}
                      </a>
                    ) : (
                      content
                    )}
                  </li>
                );
              })
            : children}
        </ol>

        {canCollapse && parent?.href ? (
          <a
            href={parent.href}
            data-slot="breadcrumbs-back"
            className="hidden min-h-11 items-center gap-1 rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] px-2 py-1 font-medium text-[var(--ui-card-foreground)] no-underline transition-colors ui-focus-ring hover:bg-[var(--ui-muted)] max-[47.99rem]:inline-flex"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{backLabel ?? parent.label}</span>
          </a>
        ) : null}
      </nav>
    );
  },
);
Breadcrumbs.displayName = "Breadcrumbs";

function findParent(
  items: BreadcrumbItem[],
  currentIndex: number,
): BreadcrumbItem | undefined {
  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.href) return item;
  }
  return undefined;
}

function Separator({ separator }: { separator: BreadcrumbsSeparator }) {
  if (separator === "slash") {
    return (
      <span
        aria-hidden="true"
        data-slot="breadcrumbs-separator"
        className="shrink-0 text-[var(--ui-muted-foreground)]"
      >
        /
      </span>
    );
  }
  if (separator === "dot") {
    return (
      <span
        aria-hidden="true"
        data-slot="breadcrumbs-separator"
        className="size-1 shrink-0 rounded-full bg-[var(--ui-muted-foreground)]"
      />
    );
  }
  return (
    <ChevronRight
      aria-hidden="true"
      data-slot="breadcrumbs-separator"
      className="size-3.5 shrink-0 text-[var(--ui-muted-foreground)]"
    />
  );
}
