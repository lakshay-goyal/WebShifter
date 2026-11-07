export interface FilterParam {
  name: string;
  value: string;
}

export interface FilterParamGroup {
  name: string;
  values: string[];
}

export type SortDirection = "asc" | "desc";

export interface SortDescriptor<Key extends string = string> {
  key: Key;
  direction: SortDirection;
}

export interface SortTokenOptions {
  separator?: string;
  defaultDirection?: SortDirection;
  ascendingSuffix?: string;
  descendingSuffix?: string;
}

export interface ToggleFilterOptions {
  /** Param names where only one value may be active at a time. */
  exclusiveNames?: readonly string[];
  /** Set false to replace an existing value instead of appending. */
  append?: boolean;
}

const DEFAULT_EXCLUDED_PARAMS = new Set([
  "after",
  "before",
  "cursor",
  "page",
  "sort",
  "sort_by",
  "q",
  "query",
  "view",
]);

/**
 * Reads every non-pagination parameter as a filter group. Callers can pass an
 * allow-list/deny-list so analytics, sort and UI-only params stay out.
 */
export function readFilterParamGroups(
  searchParams: URLSearchParams,
  options: {
    exclude?: readonly string[];
    include?: readonly string[];
    extraPaginationParams?: readonly string[];
  } = {},
): FilterParamGroup[] {
  const excluded = new Set(options.exclude ?? []);
  for (const name of DEFAULT_EXCLUDED_PARAMS) excluded.add(name);
  for (const name of options.extraPaginationParams ?? []) excluded.add(name);
  const included = options.include ? new Set(options.include) : null;

  const groups = new Map<string, string[]>();
  for (const [name, value] of searchParams) {
    if (excluded.has(name) || (included && !included.has(name))) continue;
    const values = groups.get(name) ?? [];
    values.push(value);
    groups.set(name, values);
  }

  return [...groups].map(([name, values]) => ({ name, values }));
}

export function toggleFilterParam(
  searchParams: URLSearchParams,
  param: FilterParam,
  options: ToggleFilterOptions = {},
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  const exclusive = new Set(options.exclusiveNames ?? []);
  const current = next.getAll(param.name);
  const alreadyActive = current.includes(param.value);

  if (exclusive.has(param.name)) {
    next.delete(param.name);
    if (!alreadyActive) next.append(param.name, param.value);
    return next;
  }

  if (alreadyActive) {
    next.delete(param.name);
    for (const value of current) {
      if (value !== param.value) next.append(param.name, value);
    }
    return next;
  }

  if (options.append === false) next.set(param.name, param.value);
  else next.append(param.name, param.value);
  return next;
}

export function setFilterParam(
  searchParams: URLSearchParams,
  param: FilterParam,
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  next.set(param.name, param.value);
  return next;
}

export function removeFilterParam(
  searchParams: URLSearchParams,
  param: FilterParam,
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  const remaining = next.getAll(param.name).filter((value) => value !== param.value);
  next.delete(param.name);
  for (const value of remaining) next.append(param.name, value);
  return next;
}

export function removeFilterGroup(
  searchParams: URLSearchParams,
  name: string,
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  next.delete(name);
  return next;
}

/**
 * Removes filter state while preserving params the caller wants to keep (sort,
 * query, view mode, cursors).
 */
export function clearFilterParams(
  searchParams: URLSearchParams,
  options: {
    keep?: readonly string[];
    filterNames?: readonly string[];
  } = {},
): URLSearchParams {
  const keep = new Set(options.keep ?? []);
  if (options.filterNames) {
    const next = new URLSearchParams(searchParams);
    for (const name of options.filterNames) next.delete(name);
    return next;
  }

  const next = new URLSearchParams();
  for (const [name, value] of searchParams) {
    if (keep.has(name)) next.append(name, value);
  }
  return next;
}

export function countFilterParams(
  searchParams: URLSearchParams,
  options: { exclude?: readonly string[] } = {},
): number {
  return readFilterParamGroups(searchParams, options).reduce(
    (total, group) => total + group.values.length,
    0,
  );
}

export function parseSortToken<Key extends string>(
  token: string | null | undefined,
  allowedKeys: readonly Key[],
  options: SortTokenOptions & { defaultKey?: Key } = {},
): SortDescriptor<Key> | null {
  const defaultDirection = options.defaultDirection ?? "asc";
  if (!token) {
    return options.defaultKey
      ? { key: options.defaultKey, direction: defaultDirection }
      : null;
  }

  const separator = options.separator ?? "-";
  const ascendingSuffix = options.ascendingSuffix ?? "asc";
  const descendingSuffix = options.descendingSuffix ?? "desc";
  const [rawKey, rawDirection] = token.split(separator);
  const key = allowedKeys.find(
    (candidate) => candidate.toLowerCase() === rawKey?.toLowerCase(),
  );
  if (!key) return options.defaultKey
    ? { key: options.defaultKey, direction: defaultDirection }
    : null;

  const direction =
    rawDirection === descendingSuffix
      ? "desc"
      : rawDirection === ascendingSuffix
        ? "asc"
        : defaultDirection;
  return { key, direction };
}

export function toSortToken(
  descriptor: SortDescriptor,
  options: SortTokenOptions = {},
): string {
  return `${descriptor.key}${options.separator ?? "-"}${descriptor.direction}`;
}

export function nextSortDescriptor(
  current: SortDescriptor,
  key: string,
  options: { defaultDirection?: SortDirection } = {},
): SortDescriptor {
  if (current.key !== key) {
    return { key, direction: options.defaultDirection ?? "asc" };
  }
  return {
    key,
    direction: current.direction === "asc" ? "desc" : "asc",
  };
}

export interface PriceFilterBounds {
  min?: number;
  max?: number;
}

/** Clamps user-entered price bounds so a reversed range never reaches the API. */
export function normalizePriceBounds(
  bounds: PriceFilterBounds,
  options: { floor?: number; ceil?: number } = {},
): PriceFilterBounds {
  const floor = options.floor ?? 0;
  const ceil = options.ceil ?? Number.POSITIVE_INFINITY;
  let min = bounds.min;
  let max = bounds.max;

  if (min !== undefined) min = Math.min(ceil, Math.max(floor, min));
  if (max !== undefined) max = Math.min(ceil, Math.max(floor, max));
  if (min !== undefined && max !== undefined && min > max) {
    [min, max] = [max, min];
  }
  return { min, max };
}

export function serializeFilterParams(params: readonly FilterParam[]): URLSearchParams {
  const search = new URLSearchParams();
  for (const param of params) search.append(param.name, param.value);
  return search;
}
