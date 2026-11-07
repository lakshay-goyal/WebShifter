import { useEffect, type ReactNode } from "react";

import { type ProductCardData } from "~/components/ProductCard";
import { useRecentlyViewed, type RecentlyViewedOptions } from "~/lib/recently-viewed";

import {
  ProductGridSection,
  type ProductGridSectionProps,
} from "./product-grid-section";

export interface RecentlyViewedSectionProps
  extends Omit<
    ProductGridSectionProps<ProductCardData>,
    | "products"
    | "heading"
    | "renderProduct"
    | "emptyTitle"
    | "emptyDescription"
    | "emptyAction"
  > {
  /** Candidate products the section may show. Ordering comes from storage. */
  products: readonly ProductCardData[];
  heading?: ReactNode;
  /** Hide the section entirely when no history exists (default true). */
  hideWhenEmpty?: boolean;
  empty?: ReactNode;
  storageKey?: string;
  limit?: number;
}

export function RecentlyViewedSection({
  products,
  hideWhenEmpty = true,
  empty,
  storageKey,
  limit,
  heading = "Recently viewed",
  ...props
}: RecentlyViewedSectionProps) {
  const { handles, hydrated } = useRecentlyViewed({
    key: storageKey,
    limit,
  });

  const ordered = handles
    .map((handle) => products.find((product) => product.handle === handle))
    .filter((product): product is ProductCardData => Boolean(product));

  if (!hydrated) return null;
  if (ordered.length === 0) {
    return hideWhenEmpty ? null : <>{empty}</>;
  }

  return (
    <ProductGridSection
      {...props}
      heading={heading}
      products={ordered}
      priorityCount={0}
    />
  );
}

/** Records the current product without affecting render. */
export function RecentlyViewedTracker({
  handle,
  storageKey,
  limit,
}: {
  handle: string;
  storageKey?: string;
  limit?: number;
}) {
  const { record } = useRecentlyViewed({ key: storageKey, limit });

  useEffect(() => {
    record(handle);
  }, [handle, record]);

  return null;
}

export type { RecentlyViewedOptions };
