export interface SearchTermOptions {
  maxLength?: number;
  collapseWhitespace?: boolean;
  lowercase?: boolean;
}

export function normalizeSearchTerm(
  value: string | null | undefined,
  options: SearchTermOptions = {},
): string {
  let term = (value ?? "").trim();
  if (options.collapseWhitespace ?? true) term = term.replace(/\s+/g, " ");
  if (options.lowercase) term = term.toLowerCase();
  const max = options.maxLength ?? 200;
  return term.slice(0, max);
}

export function shouldRunSearch(
  term: string | null | undefined,
  options: { minLength?: number } = {},
): boolean {
  return normalizeSearchTerm(term).length >= (options.minLength ?? 1);
}

export function buildSearchHref(
  pathname: string,
  term: string,
  options: {
    queryParam?: string;
    extraParams?: URLSearchParams | Readonly<Record<string, string>>;
  } = {},
): string {
  const params =
    options.extraParams instanceof URLSearchParams
      ? new URLSearchParams(options.extraParams)
      : new URLSearchParams(options.extraParams ?? undefined);
  const normalized = normalizeSearchTerm(term);
  if (normalized) params.set(options.queryParam ?? "q", normalized);
  else params.delete(options.queryParam ?? "q");
  const search = params.toString();
  return search ? `${pathname}?${search}` : pathname;
}

export function describeSuggestionCount(
  term: string,
  count: number,
  options: { singular?: string; plural?: string } = {},
): string {
  if (count <= 0) return `No suggestions for “${term}”`;
  const singular = options.singular ?? "suggestion";
  const plural = options.plural ?? "suggestions";
  return `${count} ${count === 1 ? singular : plural} for “${term}”`;
}

export interface RankableSuggestion {
  title: string;
  keywords?: readonly string[];
  popularity?: number;
  [key: string]: unknown;
}

/**
 * Simple, deterministic suggestion ranking. Weights make the ordering tunable
 * per client (prefix matches usually matter more than tag matches).
 */
export function rankSuggestions<T extends RankableSuggestion>(
  items: readonly T[],
  term: string,
  options: {
    limit?: number;
    weights?: { exact?: number; prefix?: number; contains?: number; keyword?: number; popularity?: number };
  } = {},
): T[] {
  const normalized = normalizeSearchTerm(term, { lowercase: true });
  if (!normalized) return [...items].slice(0, options.limit ?? items.length);
  const weights = {
    exact: 100,
    prefix: 60,
    contains: 30,
    keyword: 20,
    popularity: 1,
    ...options.weights,
  };

  return items
    .map((item) => {
      const title = normalizeSearchTerm(item.title, { lowercase: true });
      let score = 0;
      if (title === normalized) score += weights.exact;
      else if (title.startsWith(normalized)) score += weights.prefix;
      else if (title.includes(normalized)) score += weights.contains;
      if (
        item.keywords?.some((keyword) =>
          normalizeSearchTerm(keyword, { lowercase: true }).includes(normalized),
        )
      ) {
        score += weights.keyword;
      }
      score += (item.popularity ?? 0) * weights.popularity;
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit ?? items.length)
    .map((entry) => entry.item);
}
