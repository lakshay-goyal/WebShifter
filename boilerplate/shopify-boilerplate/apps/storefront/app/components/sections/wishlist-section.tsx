import type { ReactNode } from "react";

import { type ProductCardData } from "~/components/ProductCard";
import { useWishlist, type WishlistOptions } from "~/lib/wishlist";

import { ProductGridSection, type ProductGridSectionProps } from "./product-grid-section";

export interface WishlistSectionProps
  extends Omit<
    ProductGridSectionProps<ProductCardData>,
    | "products"
    | "heading"
    | "renderProduct"
    | "emptyTitle"
    | "emptyDescription"
    | "emptyAction"
  > {
  products: readonly ProductCardData[];
  heading?: ReactNode;
  hideWhenEmpty?: boolean;
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  storageKey?: string;
  limit?: number;
}

export function WishlistSection({
  products,
  heading = "Your wishlist",
  hideWhenEmpty = false,
  emptyTitle = "Your wishlist is empty",
  emptyDescription = "Save products with the heart button to find them here.",
  storageKey,
  limit,
  ...props
}: WishlistSectionProps) {
  const { handles, hydrated } = useWishlist({ key: storageKey, limit });
  const saved = handles
    .map((handle) => products.find((product) => product.handle === handle))
    .filter((product): product is ProductCardData => Boolean(product));

  if (!hydrated) return null;
  if (saved.length === 0 && hideWhenEmpty) return null;

  return (
    <ProductGridSection
      {...props}
      heading={heading}
      products={saved}
      priorityCount={0}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
    />
  );
}

export type { WishlistOptions };
