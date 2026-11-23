import type { ProductLike } from "./types";

export interface RecommendationWeights {
  sameProductType?: number;
  sameVendor?: number;
  sharedTag?: number;
  samePriceBand?: number;
  inStock?: number;
}

export interface RankRelatedOptions {
  limit?: number;
  excludeHandles?: readonly string[];
  excludeIds?: readonly string[];
  inStockOnly?: boolean;
  weights?: RecommendationWeights;
  /** Maximum relative price gap that still counts as the same band (0–1). */
  priceBandTolerance?: number;
}

export interface RankedProduct<T> {
  product: T;
  score: number;
  reasons: readonly string[];
}

function priceValue(product: ProductLike): number | null {
  const amount = product.priceRange?.minVariantPrice?.amount;
  if (amount === undefined) return null;
  const value = Number.parseFloat(String(amount));
  return Number.isFinite(value) ? value : null;
}

function sharedCount(a: readonly string[] = [], b: readonly string[] = []): number {
  const right = new Set(b.map((value) => value.toLowerCase()));
  return a.filter((value) => right.has(value.toLowerCase())).length;
}

/**
 * Ranks candidate products against a source product. Every signal and weight
 * is configurable, so a client can prefer same collection/tags, same vendor, or
 * price-band adjacency without changing the algorithm.
 */
export function rankRelatedProducts<T extends ProductLike>(
  source: ProductLike,
  candidates: readonly T[],
  options: RankRelatedOptions = {},
): RankedProduct<T>[] {
  const weights = {
    sameProductType: 40,
    sameVendor: 20,
    sharedTag: 10,
    samePriceBand: 15,
    inStock: 5,
    ...options.weights,
  };
  const excludedHandles = new Set(options.excludeHandles ?? [source.handle]);
  const excludedIds = new Set(options.excludeIds ?? []);
  const sourcePrice = priceValue(source);
  const tolerance = options.priceBandTolerance ?? 0.35;

  return candidates
    .filter((candidate) => {
      if (excludedHandles.has(candidate.handle)) return false;
      if (candidate.id && excludedIds.has(candidate.id)) return false;
      if (options.inStockOnly && candidate.availableForSale === false) return false;
      return true;
    })
    .map((candidate) => {
      const reasons: string[] = [];
      let score = 0;

      if (
        source.productType &&
        candidate.productType &&
        source.productType.toLowerCase() === candidate.productType.toLowerCase()
      ) {
        score += weights.sameProductType;
        reasons.push("same-product-type");
      }
      if (
        source.vendor &&
        candidate.vendor &&
        source.vendor.toLowerCase() === candidate.vendor.toLowerCase()
      ) {
        score += weights.sameVendor;
        reasons.push("same-vendor");
      }
      const tags = sharedCount(source.tags, candidate.tags);
      if (tags > 0) {
        score += Math.min(3, tags) * weights.sharedTag;
        reasons.push("shared-tags");
      }
      const candidatePrice = priceValue(candidate);
      if (sourcePrice !== null && candidatePrice !== null && sourcePrice > 0) {
        const gap = Math.abs(candidatePrice - sourcePrice) / sourcePrice;
        if (gap <= tolerance) {
          score += weights.samePriceBand * (1 - gap / tolerance);
          reasons.push("price-band");
        }
      }
      if (candidate.availableForSale !== false) {
        score += weights.inStock;
        reasons.push("in-stock");
      }

      return { product: candidate, score, reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit ?? 4);
}

export interface CartUpsellOptions extends RankRelatedOptions {
  /** Only suggest products above this amount in the same currency. */
  minPrice?: number;
}

/**
 * Picks upsell candidates from the products already in the cart (or from an
 * explicit seed list). Products already in the cart are excluded.
 */
export function selectCartUpsells<T extends ProductLike>(
  seeds: readonly ProductLike[],
  candidates: readonly T[],
  cartHandles: readonly string[],
  options: CartUpsellOptions = {},
): RankedProduct<T>[] {
  const scored = new Map<string, RankedProduct<T>>();

  for (const seed of seeds) {
    for (const ranked of rankRelatedProducts(seed, candidates, {
      ...options,
      excludeHandles: [...(options.excludeHandles ?? []), ...cartHandles],
    })) {
      const current = scored.get(ranked.product.handle);
      if (!current || ranked.score > current.score) {
        scored.set(ranked.product.handle, ranked);
      }
    }
  }

  return [...scored.values()]
    .filter((entry) =>
      options.minPrice === undefined
        ? true
        : (priceValue(entry.product) ?? 0) >= options.minPrice,
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit ?? 4);
}
