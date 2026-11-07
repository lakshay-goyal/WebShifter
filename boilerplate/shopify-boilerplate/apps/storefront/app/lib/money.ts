import {
  compareMoney as compareMoneyCore,
  formatMoney,
  salePercent,
  toAmount,
  type Money,
} from "@agency/commerce-core";

export const DEFAULT_MONEY_LOCALE = "en-US";

/**
 * Storefront adapter around the shared money helpers. Keeping this wrapper
 * means existing routes keep a short `formatPrice(money)` call while every
 * currency rule lives in `@agency/commerce-core`.
 */
export function formatPrice(
  money: Money,
  locale: string | readonly string[] = DEFAULT_MONEY_LOCALE,
): string {
  return formatMoney(money, { locale });
}

export const compareMoney = compareMoneyCore;
export { salePercent, toAmount };
export type { Money };
