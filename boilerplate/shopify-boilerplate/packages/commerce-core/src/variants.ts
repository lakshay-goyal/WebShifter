import type {
  OptionLike,
  ProductLike,
  SelectedOption,
  VariantLike,
} from "./types";

export type AvailabilityState = "in-stock" | "low-stock" | "out-of-stock" | "preorder";

export interface VariantMatchOptions {
  caseInsensitive?: boolean;
  /** Require the variant to have exactly the supplied options. */
  requireExact?: boolean;
}

export interface OptionValueState {
  value: string;
  selected: boolean;
  exists: boolean;
  available: boolean;
}

const normalize = (value: string, caseInsensitive: boolean) =>
  caseInsensitive ? value.trim().toLowerCase() : value.trim();

export function getSelectedOptionRecord(
  options: readonly SelectedOption[],
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const option of options) record[option.name] = option.value;
  return record;
}

/** Merges updates into an existing selection while preserving option order. */
export function mergeSelectedOptions(
  current: readonly SelectedOption[],
  updates: Readonly<Record<string, string>>,
): SelectedOption[] {
  const seen = new Set<string>();
  const merged = current.map((option) => {
    seen.add(option.name);
    const next = updates[option.name];
    return next === undefined ? option : { name: option.name, value: next };
  });
  for (const [name, value] of Object.entries(updates)) {
    if (!seen.has(name)) merged.push({ name, value });
  }
  return merged;
}

/**
 * Resolves requested options against a product. Unknown option names are
 * ignored, and missing options fall back to the first option value in schema
 * order so the resulting state is always renderable.
 */
export function resolveSelectedOptions(
  product: Pick<ProductLike, "options">,
  requested: Readonly<Record<string, string>> = {},
  options: { caseInsensitive?: boolean } = {},
): SelectedOption[] {
  const caseInsensitive = options.caseInsensitive ?? true;
  const resolved: SelectedOption[] = [];

  for (const option of product.options ?? []) {
    const requestedValue = requested[option.name];
    const match =
      requestedValue === undefined
        ? undefined
        : option.values.find(
            (value) =>
              normalize(value.name, caseInsensitive) ===
              normalize(requestedValue, caseInsensitive),
          );
    const value = match ?? option.values[0];
    if (value) resolved.push({ name: option.name, value: value.name });
  }

  return resolved;
}

export function findVariantByOptions<T extends VariantLike>(
  variants: readonly T[],
  selected: readonly SelectedOption[],
  options: VariantMatchOptions = {},
): T | undefined {
  const caseInsensitive = options.caseInsensitive ?? true;
  const wanted = selected.map((option) => ({
    name: normalize(option.name, caseInsensitive),
    value: normalize(option.value, caseInsensitive),
  }));

  return variants.find((variant) => {
    const available = variant.selectedOptions.map((option) => ({
      name: normalize(option.name, caseInsensitive),
      value: normalize(option.value, caseInsensitive),
    }));
    if (options.requireExact && available.length !== wanted.length) return false;
    return wanted.every((option) =>
      available.some(
        (candidate) =>
          candidate.name === option.name && candidate.value === option.value,
      ),
    );
  });
}

export function findDefaultVariant<T extends VariantLike>(
  variants: readonly T[],
): T | undefined {
  return variants.find((variant) => variant.availableForSale) ?? variants[0];
}

export function getAvailabilityState(
  variant: Pick<VariantLike, "availableForSale" | "quantityAvailable">,
  options: { lowStockThreshold?: number; preorder?: boolean } = {},
): AvailabilityState {
  if (options.preorder) return "preorder";
  if (!variant.availableForSale) return "out-of-stock";

  const quantity = variant.quantityAvailable;
  const threshold = options.lowStockThreshold ?? 5;
  if (typeof quantity === "number" && quantity > 0 && quantity <= threshold) {
    return "low-stock";
  }
  return "in-stock";
}

export function availabilityLabel(state: AvailabilityState): string {
  switch (state) {
    case "in-stock":
      return "In stock";
    case "low-stock":
      return "Low stock";
    case "out-of-stock":
      return "Out of stock";
    case "preorder":
      return "Pre-order";
  }
}

export function isVariantPurchasable(
  variant: Pick<VariantLike, "availableForSale"> | null | undefined,
  quantity = 1,
): boolean {
  return Boolean(variant?.availableForSale) && quantity > 0;
}

export function clampQuantity(
  quantity: number,
  options: { min?: number; max?: number } = {},
): number {
  const min = options.min ?? 1;
  const max = options.max ?? 99;
  const safe = Number.isFinite(quantity) ? Math.trunc(quantity) : min;
  return Math.min(max, Math.max(min, safe));
}

/**
 * Computes which other option values remain selectable given the current
 * selection. This drives the "sold out" and "unavailable combination" state in
 * a variant picker without keeping a second copy of commerce rules in the UI.
 */
export function getOptionValueStates(
  product: Pick<ProductLike, "options" | "variants">,
  optionName: string,
  selected: readonly SelectedOption[],
  options: VariantMatchOptions = {},
): OptionValueState[] {
  const option = product.options?.find((candidate) => candidate.name === optionName);
  if (!option) return [];

  const caseInsensitive = options.caseInsensitive ?? true;
  const selectedWithoutCurrent = selected.filter(
    (candidate) => candidate.name !== optionName,
  );
  const selectedRecord = getSelectedOptionRecord(selectedWithoutCurrent);
  const variants = product.variants ?? [];

  return option.values.map((value) => {
    const declaredAvailable = value.available ?? value.exists ?? true;
    const matches = variants.filter((variant) => {
      const variantRecord = getSelectedOptionRecord(variant.selectedOptions);
      const sameBase = Object.entries(selectedRecord).every(([name, selectedValue]) => {
        const candidate = Object.entries(variantRecord).find(
          ([candidateName]) =>
            normalize(candidateName, caseInsensitive) === normalize(name, caseInsensitive),
        );
        return (
          candidate !== undefined &&
          normalize(candidate[1], caseInsensitive) ===
            normalize(selectedValue, caseInsensitive)
        );
      });
      if (!sameBase) return false;
      const valueMatch = variant.selectedOptions.find(
        (candidate) =>
          normalize(candidate.name, caseInsensitive) ===
          normalize(optionName, caseInsensitive),
      );
      return (
        valueMatch !== undefined &&
        normalize(valueMatch.value, caseInsensitive) ===
          normalize(value.name, caseInsensitive)
      );
    });

    return {
      value: value.name,
      selected:
        selected.find((candidate) => candidate.name === optionName)?.value === value.name,
      exists: variants.length > 0 ? matches.length > 0 : declaredAvailable,
      available:
        variants.length > 0 ? matches.some((variant) => variant.availableForSale) : declaredAvailable,
    };
  });
}

/** Immutable option signature used for memo keys and optimistic line ids. */
export function getOptionSignature(
  options: readonly SelectedOption[],
  optionsConfig: {
    caseInsensitive?: boolean;
    separator?: string;
    pairSeparator?: string;
  } = {},
): string {
  const caseInsensitive = optionsConfig.caseInsensitive ?? true;
  const pairSeparator = optionsConfig.pairSeparator ?? "=";
  return [...options]
    .map((option) => ({
      name: normalize(option.name, caseInsensitive),
      value: normalize(option.value, caseInsensitive),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((option) => `${option.name}${pairSeparator}${option.value}`)
    .join(optionsConfig.separator ?? "&");
}

export function firstAvailableValue(
  option: OptionLike,
  product: Pick<ProductLike, "variants" | "options">,
  selected: readonly SelectedOption[],
): string | undefined {
  return getOptionValueStates(product, option.name, selected).find(
    (state) => state.available,
  )?.value;
}
