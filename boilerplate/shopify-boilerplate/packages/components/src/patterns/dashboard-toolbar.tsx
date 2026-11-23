import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

const dashboardToolbarVariants = cva("min-w-0", {
  variants: {
    variant: {
      default:
        "flex flex-col gap-4 border-b border-[var(--ui-border)] pb-4",
      compact:
        "flex flex-col gap-3 border-b border-[var(--ui-border)] pb-3",
      sticky:
        "sticky top-0 z-20 flex flex-col gap-3 border-b border-[var(--ui-border)] bg-[var(--ui-background)] py-3",
    },
  },
  defaultVariants: { variant: "default" },
});

export type DashboardToolbarVariant = NonNullable<
  VariantProps<typeof dashboardToolbarVariants>["variant"]
>;

export interface DashboardToolbarProps
  extends Omit<HTMLAttributes<HTMLElement>, "title">,
    VariantProps<typeof dashboardToolbarVariants> {
  heading: ReactNode;
  description?: ReactNode;
  /**
   * Supply a number for the generic "n results" wording, or any node when the
   * surface uses different result language.
   */
  resultCount?: ReactNode;
  /** A real search form (for example `SearchInput`). */
  search?: ReactNode;
  filters?: ReactNode;
  primaryAction?: ReactNode;
  /** Destructive or bulk controls. Only rendered while a selection exists. */
  bulkActions?: ReactNode;
  selectedCount?: number;
  headingAs?: "h1" | "h2" | "h3";
}

export const DashboardToolbar = forwardRef<HTMLElement, DashboardToolbarProps>(
  (
    {
      className,
      variant = "default",
      heading,
      description,
      resultCount,
      search,
      filters,
      primaryAction,
      bulkActions,
      selectedCount,
      headingAs = "h2",
      ...props
    },
    ref,
  ) => {
    const headingId = useId();
    const resolvedVariant = variant ?? "default";
    const hasSelection =
      typeof selectedCount === "number" && selectedCount > 0 && hasContent(bulkActions);
    const showActions = hasContent(primaryAction) || hasSelection;
    const showControls = hasContent(search) || hasContent(filters);
    const resultLabel =
      typeof resultCount === "number"
        ? `${resultCount} ${resultCount === 1 ? "result" : "results"}`
        : resultCount;

    return (
      <section
        ref={ref}
        aria-labelledby={headingId}
        data-slot="dashboard-toolbar"
        data-variant={resolvedVariant}
        className={cn(dashboardToolbarVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        <div
          data-slot="dashboard-toolbar-heading-row"
          className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
        >
          <div data-slot="dashboard-toolbar-heading-block" className="min-w-0">
            {createElement(
              headingAs,
              {
                id: headingId,
                "data-slot": "dashboard-toolbar-heading",
                className: cn(
                  "m-0 font-semibold leading-tight text-[var(--ui-foreground)]",
                  resolvedVariant === "compact"
                    ? "text-[var(--ui-font-size-lg)]"
                    : "text-[var(--ui-font-size-xl)]",
                ),
              },
              heading,
            )}

            {hasContent(description) ? (
              <p
                data-slot="dashboard-toolbar-description"
                className="m-0 mt-1 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
              >
                {description}
              </p>
            ) : null}

            {hasContent(resultCount) ? (
              <p
                role="status"
                data-slot="dashboard-toolbar-result-count"
                className="m-0 mt-1 text-sm text-[var(--ui-muted-foreground)]"
              >
                {resultLabel}
              </p>
            ) : null}
          </div>

          {showActions ? (
            <div
              data-slot="dashboard-toolbar-actions"
              className="flex flex-wrap items-center gap-2 sm:justify-end"
            >
              {hasSelection ? (
                <div
                  role="group"
                  aria-label="Bulk actions"
                  data-slot="dashboard-toolbar-bulk-actions"
                  className="flex flex-wrap items-center gap-2 rounded-[var(--ui-radius-sm)] bg-[var(--ui-muted)] px-2.5 py-1.5"
                >
                  <span
                    aria-live="polite"
                    className="text-sm font-medium tabular-nums text-[var(--ui-foreground)]"
                  >
                    {selectedCount} selected
                  </span>
                  {bulkActions}
                </div>
              ) : null}
              {hasContent(primaryAction) ? primaryAction : null}
            </div>
          ) : null}
        </div>

        {showControls ? (
          <div
            data-slot="dashboard-toolbar-controls"
            className="flex flex-col gap-3 lg:flex-row lg:items-end"
          >
            {hasContent(search) ? (
              <div data-slot="dashboard-toolbar-search" className="min-w-0 lg:flex-1">
                {search}
              </div>
            ) : null}
            {hasContent(filters) ? (
              <div
                data-slot="dashboard-toolbar-filters"
                className="flex flex-wrap items-center gap-2"
              >
                {filters}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    );
  },
);
DashboardToolbar.displayName = "DashboardToolbar";
