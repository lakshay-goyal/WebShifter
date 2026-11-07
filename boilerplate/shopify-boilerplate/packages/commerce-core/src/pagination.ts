export interface CursorPageInfo {
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
  startCursor?: string | null;
  endCursor?: string | null;
}

export interface CursorPagingOptions {
  cursorParam?: string;
  pageSize?: number;
}

export const DEFAULT_PAGE_SIZE = 24;

/** Returns a copy of the query string with the cursor replaced (or removed). */
export function withCursor(
  searchParams: URLSearchParams,
  cursor: string | null | undefined,
  options: CursorPagingOptions = {},
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  const param = options.cursorParam ?? "after";
  next.delete(param);
  if (cursor) next.set(param, cursor);
  return next;
}

export function withoutCursor(
  searchParams: URLSearchParams,
  options: CursorPagingOptions = {},
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  next.delete(options.cursorParam ?? "after");
  return next;
}

export function buildCursorHref(
  pathname: string,
  searchParams: URLSearchParams,
  cursor: string | null | undefined,
  options: CursorPagingOptions = {},
): string {
  const next = withCursor(searchParams, cursor, options);
  const search = next.toString();
  return search ? `${pathname}?${search}` : pathname;
}

export function getPageSize(
  searchParams: URLSearchParams,
  options: { param?: string; defaultSize?: number; min?: number; max?: number } = {},
): number {
  const raw = Number.parseInt(
    searchParams.get(options.param ?? "first") ?? "",
    10,
  );
  const fallback = options.defaultSize ?? DEFAULT_PAGE_SIZE;
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(options.max ?? 100, Math.max(options.min ?? 1, raw));
}

/** Appends a page without mutating the caller's array or duplicating IDs. */
export function mergePages<T>(
  current: readonly T[],
  next: readonly T[],
  getId: (item: T) => string,
): T[] {
  const seen = new Set(current.map(getId));
  const merged = [...current];
  for (const item of next) {
    const id = getId(item);
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(item);
  }
  return merged;
}

export function pageRangeLabel(
  page: number,
  pageSize: number,
  total?: number,
  options: { itemNoun?: string } = {},
): string {
  const safePage = Math.max(1, Math.trunc(page));
  const safeSize = Math.max(1, Math.trunc(pageSize));
  const start = (safePage - 1) * safeSize + 1;
  const end = total === undefined ? safePage * safeSize : Math.min(total, safePage * safeSize);
  const noun = options.itemNoun ?? "items";
  return total === undefined
    ? `Showing ${start}–${end} ${noun}`
    : `Showing ${start}–${end} of ${total} ${noun}`;
}

export function hasNextPage(pageInfo: CursorPageInfo | null | undefined): pageInfo is CursorPageInfo & {
  hasNextPage: true;
  endCursor: string;
} {
  return Boolean(pageInfo?.hasNextPage && pageInfo.endCursor);
}
