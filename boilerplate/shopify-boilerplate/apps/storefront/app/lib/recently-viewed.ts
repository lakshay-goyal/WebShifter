import { useCallback, useEffect, useState } from "react";

export const RECENTLY_VIEWED_KEY = "agency:recently-viewed";
export const RECENTLY_VIEWED_LIMIT = 12;

export interface RecentlyViewedOptions {
  key?: string;
  limit?: number;
  storage?: Storage | null;
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readRecentlyViewedHandles(options: RecentlyViewedOptions = {}): string[] {
  const storage = resolveStorage(options.storage);
  if (!storage) return [];
  const limit = options.limit ?? RECENTLY_VIEWED_LIMIT;
  try {
    const parsed: unknown = JSON.parse(storage.getItem(options.key ?? RECENTLY_VIEWED_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export function recordRecentlyViewedHandle(
  handle: string,
  options: RecentlyViewedOptions = {},
): string[] {
  const storage = resolveStorage(options.storage);
  const limit = options.limit ?? RECENTLY_VIEWED_LIMIT;
  const key = options.key ?? RECENTLY_VIEWED_KEY;
  const current = readRecentlyViewedHandles({ ...options, storage });
  const next = [handle, ...current.filter((value) => value !== handle)].slice(0, limit);
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage can be blocked; callers still get the in-memory list.
    }
  }
  return next;
}

export function clearRecentlyViewed(options: RecentlyViewedOptions = {}): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  try {
    storage.removeItem(options.key ?? RECENTLY_VIEWED_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

export function useRecentlyViewed(options: RecentlyViewedOptions = {}) {
  const key = options.key ?? RECENTLY_VIEWED_KEY;
  const limit = options.limit ?? RECENTLY_VIEWED_LIMIT;
  const [handles, setHandles] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHandles(readRecentlyViewedHandles({ key, limit }));
    setHydrated(true);
  }, [key, limit]);

  const record = useCallback(
    (handle: string) => {
      setHandles(recordRecentlyViewedHandle(handle, { key, limit }));
    },
    [key, limit],
  );

  const clear = useCallback(() => {
    clearRecentlyViewed({ key, limit });
    setHandles([]);
  }, [key, limit]);

  return { handles, hydrated, record, clear };
}
