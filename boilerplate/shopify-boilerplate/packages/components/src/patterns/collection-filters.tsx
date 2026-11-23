import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Button } from "../actions";
import { Badge } from "../content";
import { EmptyState } from "../feedback";
import { Checkbox, Radio, RadioGroup, Select } from "../forms";
import { Filter } from "../icons";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "../overlays";
import { cn } from "../lib/cn";

export type CollectionFiltersVariant = "sidebar" | "inline" | "drawer";
export type CollectionFilterFacetType = "checkbox" | "radio";

export interface CollectionFilterOption {
  value: string;
  label: ReactNode;
  /** Real result count for the facet. Omit when unknown. */
  count?: number;
  selected?: boolean;
  disabled?: boolean;
}

export interface CollectionFilterGroup {
  id: string;
  label: ReactNode;
  options: CollectionFilterOption[];
  /** Checkbox facets accept multiple values; radio facets accept one. */
  type?: CollectionFilterFacetType;
  /** Overrides `id` as the submitted form field name. */
  name?: string;
  description?: ReactNode;
}

export interface CollectionFilterSortOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface CollectionFiltersProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "onReset"> {
  variant?: CollectionFiltersVariant;
  groups: CollectionFilterGroup[];
  sort?: CollectionFilterSortOption[];
  /** Current sort value. `sortValue` is accepted as a clearer alias. */
  value?: string;
  sortValue?: string;
  onSortChange?: (value: string) => void;
  sortLabel?: string;
  sortName?: string;
  resultCount?: number;
  resultLabel?: ReactNode;
  activeCount?: number;
  onApply?: (event: FormEvent<HTMLFormElement>) => void;
  onReset?: () => void;
  mobileOpen?: boolean;
  defaultMobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
  applyLabel?: ReactNode;
  resetLabel?: ReactNode;
  filtersLabel?: string;
  resultsLabel?: string;
  pending?: boolean;
  heading?: ReactNode;
  headingAs?: "h2" | "h3";
  children?: ReactNode;
  pagination?: ReactNode;
  emptyState?: ReactNode;
}

const layoutVariants = cva("min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]", {
  variants: {
    variant: {
      sidebar:
        "grid gap-6 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:items-start",
      inline: "flex flex-col gap-6",
      drawer: "flex flex-col gap-4",
    },
  },
  defaultVariants: { variant: "sidebar" },
});

const facetLabel = (option: CollectionFilterOption) => (
  <span
    data-slot="collection-filters-option-label"
    className="flex min-w-0 items-baseline justify-between gap-3"
  >
    <span className="min-w-0 [overflow-wrap:anywhere]">{option.label}</span>
    {option.count !== undefined ? (
      <span className="shrink-0 text-xs tabular-nums text-[var(--ui-muted-foreground)]">
        <span aria-hidden="true">{option.count}</span>
        <span className="sr-only">
          {option.count === 1 ? "1 result" : `${option.count} results`}
        </span>
      </span>
    ) : null}
  </span>
);

const checkboxKey = (groupId: string, value: string) => `${groupId}:${value}`;

function initialRadioSelections(
  groups: CollectionFilterGroup[],
): Record<string, string> {
  const selections: Record<string, string> = {};
  for (const group of groups) {
    if (group.type === "radio") {
      selections[group.id] =
        group.options.find((option) => option.selected)?.value ?? "";
    }
  }
  return selections;
}

function initialCheckboxSelections(
  groups: CollectionFilterGroup[],
): Record<string, boolean> {
  const selections: Record<string, boolean> = {};
  for (const group of groups) {
    if (group.type !== "radio") {
      for (const option of group.options) {
        selections[checkboxKey(group.id, option.value)] = Boolean(option.selected);
      }
    }
  }
  return selections;
}

function countActiveFilters(
  groups: CollectionFilterGroup[],
  radioSelections: Record<string, string>,
  checkboxSelections: Record<string, boolean>,
): number {
  return groups.reduce((total, group) => {
    if (group.type === "radio") {
      return total + ((radioSelections[group.id] ?? "") !== "" ? 1 : 0);
    }
    return (
      total +
      group.options.filter(
        (option) =>
          checkboxSelections[checkboxKey(group.id, option.value)] ??
          Boolean(option.selected),
      ).length
    );
  }, 0);
}

export const CollectionFilters = forwardRef<HTMLDivElement, CollectionFiltersProps>(
  (
    {
      className,
      variant = "sidebar",
      groups,
      sort,
      value,
      sortValue,
      onSortChange,
      sortLabel = "Sort by",
      sortName = "sort",
      resultCount,
      resultLabel,
      activeCount,
      onApply,
      onReset,
      mobileOpen,
      defaultMobileOpen,
      onMobileOpenChange,
      applyLabel,
      resetLabel,
      filtersLabel = "Filters",
      resultsLabel = "Products",
      pending = false,
      heading,
      headingAs = "h2",
      children,
      pagination,
      emptyState,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inlineFormId = `${generatedId}-inline`;
    const sidebarFormId = `${generatedId}-sidebar`;
    const drawerFormId = `${generatedId}-drawer`;
    const headingId = `${generatedId}-heading`;
    const [radioSelections, setRadioSelections] = useState<Record<string, string>>(
      () => initialRadioSelections(groups),
    );
    const [checkboxSelections, setCheckboxSelections] = useState<
      Record<string, boolean>
    >(() => initialCheckboxSelections(groups));

    const Heading = headingAs;
    const resolvedSortValue = sortValue ?? value;
    const resolvedActiveCount =
      activeCount ??
      countActiveFilters(groups, radioSelections, checkboxSelections);
    const resultSummary =
      resultLabel ??
      (resultCount !== undefined
        ? `${resultCount} ${resultCount === 1 ? "result" : "results"}`
        : undefined);
    const showEmpty = resultCount === 0 && !children;
    const resetFormId =
      variant === "sidebar"
        ? sidebarFormId
        : variant === "drawer"
          ? drawerFormId
          : inlineFormId;

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      onApply?.(event);
    };

    const handleReset = () => {
      setRadioSelections(initialRadioSelections(groups));
      setCheckboxSelections(initialCheckboxSelections(groups));
      onReset?.();
    };

    const renderSort = (formId: string) => {
      if (!sort || sort.length === 0) return null;
      const sortId = `${formId}-sort`;
      return (
        <div data-slot="collection-filters-sort" className="flex min-w-0 flex-col gap-1.5">
          <label
            htmlFor={sortId}
            className="text-sm font-semibold text-[var(--ui-foreground)]"
          >
            {sortLabel}
          </label>
          <Select
            id={sortId}
            name={sortName}
            value={resolvedSortValue}
            options={sort}
            onChange={(event) => onSortChange?.(event.target.value)}
          />
        </div>
      );
    };

    const renderActions = (formId: string) => (
      <div
        data-slot="collection-filters-actions"
        className="flex flex-wrap items-center gap-2"
      >
        <Button type="submit" loading={pending} disabled={pending}>
          {applyLabel ?? "Apply filters"}
        </Button>
        <Button
          type="reset"
          variant="secondary"
          form={formId}
          disabled={pending}
        >
          {resetLabel ?? "Reset"}
        </Button>
      </div>
    );

    const renderForm = (formId: string, inlineLayout: boolean) => (
      <form
        id={formId}
        data-slot="collection-filters-form"
        data-layout={inlineLayout ? "inline" : "stacked"}
        aria-busy={pending || undefined}
        className={cn(
          "flex min-w-0 flex-col gap-5",
          inlineLayout && "sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-3",
        )}
        onSubmit={handleSubmit}
        onReset={handleReset}
      >
        {groups.map((group) => {
          const name = group.name ?? group.id;
          const isRadio = group.type === "radio";
          return (
            <fieldset
              key={group.id}
              data-slot="collection-filters-group"
              data-facet-type={isRadio ? "radio" : "checkbox"}
              className="m-0 min-w-0 border-0 p-0"
            >
              <legend className="text-sm font-semibold text-[var(--ui-foreground)]">
                {group.label}
              </legend>
              {group.description ? (
                <p className="m-0 mt-1 text-xs text-[var(--ui-muted-foreground)]">
                  {group.description}
                </p>
              ) : null}

              {isRadio ? (
                <RadioGroup
                  name={name}
                  value={radioSelections[group.id] ?? ""}
                  onValueChange={(value) =>
                    setRadioSelections((previous) => ({
                      ...previous,
                      [group.id]: value,
                    }))
                  }
                  className="mt-2 flex flex-col gap-1"
                >
                  {group.options.map((option) => (
                    <Radio
                      key={option.value}
                      value={option.value}
                      label={facetLabel(option)}
                      disabled={option.disabled}
                      className="min-h-11"
                    />
                  ))}
                </RadioGroup>
              ) : (
                <div className="mt-2 flex flex-col gap-1">
                  {group.options.map((option) => {
                    const key = checkboxKey(group.id, option.value);
                    return (
                      <Checkbox
                        key={option.value}
                        name={name}
                        value={option.value}
                        checked={checkboxSelections[key] ?? Boolean(option.selected)}
                        onCheckedChange={(checked) =>
                          setCheckboxSelections((previous) => ({
                            ...previous,
                            [key]: checked,
                          }))
                        }
                        label={facetLabel(option)}
                        disabled={option.disabled}
                        className="min-h-11"
                      />
                    );
                  })}
                </div>
              )}
            </fieldset>
          );
        })}

        {renderSort(formId)}
        {renderActions(formId)}

        {pending ? (
          <p role="status" aria-live="polite" className="sr-only">
            Updating results.
          </p>
        ) : null}
      </form>
    );

    const renderDrawer = (
      <Drawer
        variant="filter"
        open={mobileOpen}
        defaultOpen={defaultMobileOpen}
        onOpenChange={onMobileOpenChange}
      >
        <DrawerTrigger className="min-h-11">
          <Filter className="size-4" aria-hidden="true" />
          {filtersLabel}
          {resolvedActiveCount > 0 ? (
            <Badge variant="soft" tone="neutral" size="xs">
              {resolvedActiveCount}
            </Badge>
          ) : null}
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <div className="min-w-0">
              <DrawerTitle>{filtersLabel}</DrawerTitle>
              <DrawerDescription>
                Select the options to include in these results.
              </DrawerDescription>
            </div>
          </DrawerHeader>
          <div className="pt-4">{renderForm(drawerFormId, false)}</div>
        </DrawerContent>
      </Drawer>
    );

    const renderResults = (toolbar?: ReactNode) => (
      <section
        data-slot="collection-filters-results"
        aria-label={resultsLabel}
        aria-busy={pending || undefined}
        className="flex min-w-0 flex-col gap-4"
      >
        {heading ? (
          <Heading
            id={headingId}
            className="m-0 text-xl font-semibold text-[var(--ui-foreground)]"
          >
            {heading}
          </Heading>
        ) : null}

        <div
          data-slot="collection-filters-result-header"
          className="flex min-w-0 flex-wrap items-center justify-between gap-3"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {resultSummary ? (
              <p
                role="status"
                aria-live="polite"
                data-slot="collection-filters-result-count"
                className="m-0 text-sm text-[var(--ui-muted-foreground)]"
              >
                {resultSummary}
              </p>
            ) : null}
            {resolvedActiveCount > 0 ? (
              <Badge variant="soft" tone="neutral" size="sm">
                {resolvedActiveCount} active
              </Badge>
            ) : null}
          </div>
          {toolbar ? <div className="min-w-0">{toolbar}</div> : null}
        </div>

        {showEmpty ? (
          <div data-slot="collection-filters-empty">
            {emptyState ?? (
              <EmptyState
                variant="panel"
                title="No products match these filters"
                titleAs="h3"
                description="Adjust the selected options or reset the filters."
                actions={
                  <Button
                    type="reset"
                    form={resetFormId}
                    variant="secondary"
                  >
                    {resetLabel ?? "Reset"}
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <div
            data-slot="collection-filters-grid"
            className="grid min-w-0 grid-cols-1 gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(16rem,100%),1fr))]"
          >
            {children}
          </div>
        )}

        {pagination ? (
          <div data-slot="collection-filters-pagination" className="min-w-0">
            {pagination}
          </div>
        ) : null}
      </section>
    );

    if (variant === "drawer") {
      return (
        <div
          ref={ref}
          data-slot="collection-filters"
          data-variant={variant}
          className={cn(layoutVariants({ variant }), className)}
          {...props}
        >
          {renderResults(renderDrawer)}
        </div>
      );
    }

    if (variant === "inline") {
      return (
        <div
          ref={ref}
          data-slot="collection-filters"
          data-variant={variant}
          className={cn(layoutVariants({ variant }), className)}
          {...props}
        >
          <div
            data-slot="collection-filters-inline-panel"
            className="min-w-0 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 sm:p-5"
          >
            {renderForm(inlineFormId, true)}
          </div>
          {renderResults()}
        </div>
      );
    }

    return (
      <div
        ref={ref}
        data-slot="collection-filters"
        data-variant={variant}
        className={cn(layoutVariants({ variant }), className)}
        {...props}
      >
        <aside
          data-slot="collection-filters-sidebar"
          aria-label={filtersLabel}
          className="hidden min-w-0 md:block"
        >
          {renderForm(sidebarFormId, false)}
        </aside>
        {renderResults(<div className="md:hidden">{renderDrawer}</div>)}
      </div>
    );
  },
);

CollectionFilters.displayName = "CollectionFilters";
