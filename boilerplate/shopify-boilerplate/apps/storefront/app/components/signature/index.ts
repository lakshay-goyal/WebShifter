import type { HomeLayoutSection } from "@agency/commerce-core";
import type { ComponentType } from "react";

import type { CollectionCardData } from "~/components/CollectionCard";
import type { ProductCardData } from "~/components/ProductCard";

/**
 * Renderers for per-client signature sections, keyed by the IDs declared in
 * packages/commerce-core/src/theme/signature-sections.json. Empty in the
 * boilerplate on purpose: see ./README.md for how a client build adds one.
 */
export interface SignatureSectionProps {
  section: HomeLayoutSection;
  /** Validated merchant fields from the registry entry. */
  fields: Readonly<Record<string, string>>;
  products: readonly ProductCardData[];
  collections: readonly CollectionCardData[];
  /** True when this is the first section (LCP): load its key media eagerly. */
  priority: boolean;
}

export const SIGNATURE_RENDERERS: Readonly<Record<string, ComponentType<SignatureSectionProps>>> = {};
