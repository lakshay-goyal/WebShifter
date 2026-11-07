import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "../icons";
import { cn } from "../lib/cn";

export const paginationVariants = cva("flex min-w-0 flex-wrap items-center gap-2", {
  variants: {
    variant: {
      boxed: "",
      pill: "",
      minimal: "",
      "load-more": "grid w-full grid-cols-1",
    },
    size: {
      sm: "",
      md: "",
    },
  },
  defaultVariants: { variant: "boxed", size: "md" },
});

const pageControlVariants = cva(
  "inline-flex items-center justify-center gap-1 rounded-[var(--ui-radius-button)] border px-3 text-sm font-medium no-underline transition-colors ui-focus-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        boxed:
          "border-[var(--ui-border)] bg-transparent text-[var(--ui-card-foreground)] hover:bg-[var(--ui-muted)] data-[current=true]:border-transparent data-[current=true]:bg-[var(--ui-primary)] data-[current=true]:text-[var(--ui-primary-foreground)]",
        pill:
          "rounded-full border-[var(--ui-border)] bg-transparent text-[var(--ui-card-foreground)] hover:bg-[var(--ui-muted)] data-[current=true]:border-transparent data-[current=true]:bg-[var(--ui-primary)] data-[current=true]:text-[var(--ui-primary-foreground)]",
        minimal:
          "border-transparent bg-transparent text-[var(--ui-card-foreground)] hover:bg-[var(--ui-muted)] data-[current=true]:bg-[var(--ui-muted)] data-[current=true]:text-[var(--ui-card-foreground)]",
        "load-more": "",
      },
      size: {
        sm: "min-h-9 min-w-9 px-2",
        md: "min-h-11 min-w-11 px-3",
      },
    },
    defaultVariants: { variant: "boxed", size: "md" },
  },
);

export type PaginationVariant = NonNullable<
  VariantProps<typeof paginationVariants>["variant"]
>;
export type PaginationSize = NonNullable<VariantProps<typeof paginationVariants>["size"]>;

export interface PaginationLabels {
  navigation?: string;
  previous?: string;
  next?: string;
  page?: (page: number) => string;
  loadMore?: string;
  loading?: string;
}

export interface PaginationProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  variant?: PaginationVariant;
  size?: PaginationSize;
  /** Current 1-based page. `page` is accepted as an alias. */
  current?: number;
  page?: number;
  pageCount: number;
  onPageChange?: (page: number) => void;
  /** Builds a real URL for a page. When omitted, controls are buttons. */
  hrefForPage?: (page: number) => string | undefined;
  siblingCount?: number;
  disabled?: boolean;
  busy?: boolean;
  labels?: PaginationLabels;
  summary?: ReactNode;
  children?: ReactNode;
}

type PageToken = number | "ellipsis-start" | "ellipsis-end";

export const Pagination = forwardRef<HTMLElement, PaginationProps>(
  (
    {
      variant = "boxed",
      size = "md",
      current,
      page,
      pageCount,
      onPageChange,
      hrefForPage,
      siblingCount = 1,
      disabled = false,
      busy = false,
      labels,
      summary,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const total = Math.max(0, Math.floor(pageCount));
    const active = Math.min(Math.max(page ?? current ?? 1, 1), Math.max(total, 1));
    const ariaLabel = props["aria-label"] ?? labels?.navigation ?? "Pagination";
    const pageLabel = labels?.page ?? ((value: number) => `Page ${value}`);
    const tokens = buildRange(active, total, siblingCount);
    const previousTarget = active - 1;
    const nextTarget = active + 1;

    const hrefFor = (target: number): string | undefined => {
      if (!hrefForPage || disabled) return undefined;
      const href = hrefForPage(target);
      return href || undefined;
    };

    const renderStep = (
      target: number,
      label: string,
      icon: ReactNode,
      direction: "previous" | "next",
    ) => {
      const available = !disabled && target >= 1 && target <= total;
      if (!available) {
        return (
          <span
            data-slot={`pagination-${direction}`}
            aria-disabled="true"
            aria-label={label}
            className={cn(
              pageControlVariants({ variant, size }),
              "pointer-events-none border-transparent bg-transparent text-[var(--ui-muted-foreground)] opacity-60",
            )}
          >
            {icon}
            <span className="hidden sm:inline">{label}</span>
          </span>
        );
      }

      const href = hrefFor(target);
      if (href) {
        return (
          <a
            href={href}
            data-slot={`pagination-${direction}`}
            aria-label={label}
            className={pageControlVariants({ variant, size })}
            onClick={() => onPageChange?.(target)}
          >
            {icon}
            <span className="hidden sm:inline">{label}</span>
          </a>
        );
      }

      return (
        <button
          type="button"
          data-slot={`pagination-${direction}`}
          aria-label={label}
          disabled={disabled || !onPageChange}
          className={pageControlVariants({ variant, size })}
          onClick={() => onPageChange?.(target)}
        >
          {icon}
          <span className="hidden sm:inline">{label}</span>
        </button>
      );
    };

    if (variant === "load-more") {
      const atEnd = active >= total || total === 0;
      const target = Math.min(active + 1, Math.max(total, 1));
      const label = busy
        ? labels?.loading ?? "Loading\u2026"
        : labels?.loadMore ?? "Load more";
      const loadMoreClass = cn(
        "flex w-full items-center justify-center gap-2 rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] bg-transparent px-4 py-3 text-center text-sm font-medium text-[var(--ui-card-foreground)] no-underline transition-colors ui-focus-ring hover:bg-[var(--ui-muted)] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "min-h-9" : "min-h-11",
      );

      return (
        <nav
          ref={ref}
          data-slot="pagination"
          data-variant={variant}
          data-size={size}
          aria-label={ariaLabel}
          aria-busy={busy || undefined}
          {...props}
          className={cn(paginationVariants({ variant, size }), className)}
        >
          {summary ? (
            <p data-slot="pagination-summary" className="m-0 mb-2 text-sm text-[var(--ui-muted-foreground)]">
              {summary}
            </p>
          ) : null}
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0">
            <li className="flex min-w-0">
              <button
                type="button"
                data-slot="pagination-load-more"
                aria-busy={busy || undefined}
                disabled={atEnd || disabled || busy || !onPageChange}
                className={loadMoreClass}
                onClick={() => onPageChange?.(target)}
              >
                {label}
                {!busy ? <ChevronRight className="size-4" aria-hidden="true" /> : null}
              </button>
            </li>
          </ul>
          {children}
        </nav>
      );
    }

    return (
      <nav
        ref={ref}
        data-slot="pagination"
        data-variant={variant}
        data-size={size}
        aria-label={ariaLabel}
        aria-busy={busy || undefined}
        {...props}
        className={cn(paginationVariants({ variant, size }), className)}
      >
        {summary ? (
          <p data-slot="pagination-summary" className="m-0 mb-2 w-full text-sm text-[var(--ui-muted-foreground)]">
            {summary}
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
          <li>
            {renderStep(
              previousTarget,
              labels?.previous ?? "Previous",
              <ChevronLeft className="size-4" aria-hidden="true" />,
              "previous",
            )}
          </li>

          {tokens.map((token) => {
            if (typeof token !== "number") {
              return (
                <li key={token} data-slot="pagination-ellipsis">
                  <span
                    aria-hidden="true"
                    className={cn(
                      pageControlVariants({ variant, size }),
                      "pointer-events-none border-transparent bg-transparent text-[var(--ui-muted-foreground)]",
                    )}
                  >
                    {"\u2026"}
                  </span>
                </li>
              );
            }

            const isCurrent = token === active;
            const href = hrefFor(token);
            const controlClass = pageControlVariants({ variant, size });

            return (
              <li key={token} data-slot="pagination-page">
                {href ? (
                  <a
                    href={href}
                    aria-label={pageLabel(token)}
                    aria-current={isCurrent ? "page" : undefined}
                    data-current={isCurrent ? "true" : undefined}
                    className={controlClass}
                    onClick={() => onPageChange?.(token)}
                  >
                    {token}
                  </a>
                ) : (
                  <button
                    type="button"
                    aria-label={pageLabel(token)}
                    aria-current={isCurrent ? "page" : undefined}
                    data-current={isCurrent ? "true" : undefined}
                    disabled={disabled || !onPageChange}
                    className={controlClass}
                    onClick={() => onPageChange?.(token)}
                  >
                    {token}
                  </button>
                )}
              </li>
            );
          })}

          <li>
            {renderStep(
              nextTarget,
              labels?.next ?? "Next",
              <ChevronRight className="size-4" aria-hidden="true" />,
              "next",
            )}
          </li>
        </ul>
        {children}
      </nav>
    );
  },
);
Pagination.displayName = "Pagination";

function buildRange(current: number, pageCount: number, siblingCount: number): PageToken[] {
  if (pageCount <= 0) return [];
  const siblings = Math.max(0, Math.floor(siblingCount));
  const visibleCount = siblings * 2 + 5;
  if (pageCount <= visibleCount) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const left = Math.max(current - siblings, 1);
  const right = Math.min(current + siblings, pageCount);
  const tokens: PageToken[] = [1];

  if (left > 2) {
    tokens.push("ellipsis-start");
  } else {
    for (let page = 2; page < left; page += 1) tokens.push(page);
  }

  for (let page = Math.max(left, 2); page <= right; page += 1) {
    tokens.push(page);
  }

  if (right < pageCount - 1) {
    tokens.push("ellipsis-end");
  } else {
    for (let page = right + 1; page < pageCount; page += 1) tokens.push(page);
  }

  if (tokens[tokens.length - 1] !== pageCount) {
    tokens.push(pageCount);
  }
  return tokens;
}
