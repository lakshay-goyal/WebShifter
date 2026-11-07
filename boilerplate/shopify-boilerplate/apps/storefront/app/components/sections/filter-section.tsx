import { useId, type ReactNode } from "react";

import {
  ActiveFilterChips,
  FacetForm,
  FilterDrawer,
  Toolbar,
  type BrowseFilter,
  type SortOption,
} from "~/components/CollectionBrowse";

export interface FilterSectionProps {
  availableFilters: readonly BrowseFilter[];
  currencyCode: string;
  children: ReactNode;
  /** Show the sort/result toolbar above the grid. */
  showToolbar?: boolean;
  countText?: string;
  sortOptions?: readonly SortOption[];
  defaultSortValue?: string;
  /** Needed by the toolbar and active chips. */
  basePath?: string;
  clearAllTo?: string;
  showActiveChips?: boolean;
  showSidebar?: boolean;
  showDrawer?: boolean;
  drawerId?: string;
  heading?: ReactNode;
  extraHiddenInputs?: ReactNode;
  resultsClassName?: string;
  className?: string;
}

/**
 * Composition shell for collection/search filtering. It reuses the existing
 * Hydrogen-aware toolbar, facets, drawer and active chips so every page keeps
 * one source of filter behavior while labels and layout stay tunable.
 */
export function FilterSection({
  availableFilters,
  currencyCode,
  children,
  showToolbar = true,
  countText,
  sortOptions,
  defaultSortValue,
  basePath,
  clearAllTo,
  showActiveChips = true,
  showSidebar = true,
  showDrawer = true,
  drawerId,
  heading = "Filters",
  extraHiddenInputs,
  resultsClassName,
  className,
}: FilterSectionProps) {
  const headingId = useId();
  const canShowChips = showActiveChips && basePath && clearAllTo;

  return (
    <div className={className}>
      {showToolbar && countText && sortOptions && defaultSortValue ? (
        <Toolbar
          countText={countText}
          sortOptions={[...sortOptions]}
          defaultSortValue={defaultSortValue}
          extraHiddenInputs={extraHiddenInputs}
          filterDrawerId={drawerId}
        />
      ) : null}
      {canShowChips ? (
        <ActiveFilterChips
          basePath={basePath}
          clearAllTo={clearAllTo}
          currencyCode={currencyCode}
        />
      ) : null}
      <div className="lg:grid lg:grid-cols-[15rem_1fr] lg:gap-10">
        {showSidebar ? (
          <aside className="hidden lg:block" aria-labelledby={headingId}>
            <div className="sticky top-8">
              <h2 id={headingId} className="type-heading-sm text-on-surface mb-2">
                {heading}
              </h2>
              <FacetForm
                availableFilters={availableFilters}
                currencyCode={currencyCode}
                extraHiddenInputs={extraHiddenInputs}
              />
            </div>
          </aside>
        ) : null}
        <div className={resultsClassName}>{children}</div>
      </div>
      {showDrawer ? (
        <FilterDrawer
          availableFilters={availableFilters}
          currencyCode={currencyCode}
          extraHiddenInputs={extraHiddenInputs}
          id={drawerId}
        />
      ) : null}
    </div>
  );
}
