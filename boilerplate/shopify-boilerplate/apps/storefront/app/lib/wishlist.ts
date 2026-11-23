import { useCallback, useEffect, useState } from "react";

export const WISHLIST_KEY = "agency:wishlist";
export const WISHLIST_LIMIT = 100;

export interface WishlistOptions {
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

export function readWishlist(options: WishlistOptions = {}): string[] {
  const storage = resolveStorage(options.storage);
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(
      storage.getItem(options.key ?? WISHLIST_KEY) ?? "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .slice(0, options.limit ?? WISHLIST_LIMIT);
  } catch {
    return [];
  }
}

export function writeWishlist(handles: readonly string[], options: WishlistOptions = {}): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  try {
    storage.setItem(
      options.key ?? WISHLIST_KEY,
      JSON.stringify([...new Set(handles)].slice(0, options.limit ?? WISHLIST_LIMIT)),
    );
  } catch {
    // Ignore blocked storage.
  }
}

export function toggleWishlistHandle(
  handle: string,
  options: WishlistOptions = {},
): string[] {
  const current = readWishlist(options);
  const next = current.includes(handle)
    ? current.filter((value) => value !== handle)
    : [...current, handle];
  writeWishlist(next, options);
  return next;
}

export function isWishlisted(handle: string, options: WishlistOptions = {}): boolean {
  return readWishlist(options).includes(handle);
}

export function useWishlist(options: WishlistOptions = {}) {
  const key = options.key ?? WISHLIST_KEY;
  const limit = options.limit ?? WISHLIST_LIMIT;
  const [handles, setHandles] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHandles(readWishlist({ key, limit }));
    setHydrated(true);
  }, [key, limit]);

  const toggle = useCallback(
    (handle: string) => {
      setHandles(toggleWishlistHandle(handle, { key, limit }));
    },
    [key, limit],
  );

  const clear = useCallback(() => {
    writeWishlist([], { key, limit });
    setHandles([]);
  }, [key, limit]);

  return {
    handles,
    hydrated,
    isWishlisted: (handle: string) => handles.includes(handle),
    toggle,
    clear,
  };
}
