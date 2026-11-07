import type { CurrencyCode, Money } from "./types";

export const DEFAULT_LOCALE = "en-US";

export interface FormatMoneyOptions {
  locale?: string | readonly string[];
  currencyDisplay?: "symbol" | "narrowSymbol" | "code" | "name";
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

function resolveLocale(locale: FormatMoneyOptions["locale"]): string | string[] {
  if (locale === undefined) return DEFAULT_LOCALE;
  return typeof locale === "string" ? locale : [...locale];
}

/** Parses a Shopify money string without ever returning `NaN` for callers. */
export function toAmount(value: string | number): number {
  const amount = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(amount) ? amount : 0;
}

/** Currency fraction digits, so rounding stays correct for JPY/KWD etc. */
export function getCurrencyFractionDigits(
  currencyCode: CurrencyCode,
  locale: FormatMoneyOptions["locale"] = DEFAULT_LOCALE,
): number {
  return (
    new Intl.NumberFormat(resolveLocale(locale), {
      style: "currency",
      currency: currencyCode,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function roundMoney(
  value: number,
  currencyCode: CurrencyCode,
  options: { locale?: FormatMoneyOptions["locale"] } = {},
): number {
  const digits = getCurrencyFractionDigits(currencyCode, options.locale);
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(money: Money, options: FormatMoneyOptions = {}): string {
  const formatter = new Intl.NumberFormat(resolveLocale(options.locale), {
    style: "currency",
    currency: money.currencyCode,
    currencyDisplay: options.currencyDisplay ?? "symbol",
    minimumFractionDigits: options.minimumFractionDigits,
    maximumFractionDigits: options.maximumFractionDigits,
  });
  return formatter.format(toAmount(money.amount));
}

export function isSameCurrency(
  a: Pick<Money, "currencyCode">,
  b: Pick<Money, "currencyCode">,
): boolean {
  return a.currencyCode === b.currencyCode;
}

export function compareMoney(
  a: Money | null | undefined,
  b: Money | null | undefined,
  options: { strictCurrency?: boolean } = {},
): number {
  if (!a || !b) return 0;
  if (options.strictCurrency !== false && !isSameCurrency(a, b)) {
    throw new Error(`Cannot compare ${a.currencyCode} with ${b.currencyCode}`);
  }
  return toAmount(a.amount) - toAmount(b.amount);
}

export function addMoney(a: Money, b: Money): Money {
  if (!isSameCurrency(a, b)) {
    throw new Error(`Cannot add ${a.currencyCode} to ${b.currencyCode}`);
  }
  return {
    amount: String(roundMoney(toAmount(a.amount) + toAmount(b.amount), a.currencyCode)),
    currencyCode: a.currencyCode,
  };
}

export function multiplyMoney(money: Money, quantity: number): Money {
  const safeQuantity = Number.isFinite(quantity) ? quantity : 0;
  return {
    amount: String(roundMoney(toAmount(money.amount) * safeQuantity, money.currencyCode)),
    currencyCode: money.currencyCode,
  };
}

export function sumMoney(
  values: readonly Money[],
  options: { currencyCode?: CurrencyCode; locale?: FormatMoneyOptions["locale"] } = {},
): Money {
  const currencyCode = values[0]?.currencyCode ?? options.currencyCode;
  if (!currencyCode) {
    throw new Error("sumMoney needs at least one value or an explicit currencyCode");
  }
  for (const value of values) {
    if (value.currencyCode !== currencyCode) {
      throw new Error(`Cannot sum ${value.currencyCode} with ${currencyCode}`);
    }
  }
  const total = values.reduce((sum, value) => sum + toAmount(value.amount), 0);
  return {
    amount: String(roundMoney(total, currencyCode, { locale: options.locale })),
    currencyCode,
  };
}

export function minMoney(values: readonly Money[]): Money | null {
  if (values.length === 0) return null;
  let current = values[0]!;
  for (const value of values.slice(1)) {
    if (compareMoney(value, current) < 0) current = value;
  }
  return current;
}

export function maxMoney(values: readonly Money[]): Money | null {
  if (values.length === 0) return null;
  let current = values[0]!;
  for (const value of values.slice(1)) {
    if (compareMoney(value, current) > 0) current = value;
  }
  return current;
}

export function isZeroMoney(money: Money): boolean {
  return toAmount(money.amount) === 0;
}

/** Whole-number sale percentage, or `null` when there is no real markdown. */
export function salePercent(
  price: Money,
  compareAtPrice: Money | null | undefined,
  options: { round?: "nearest" | "floor" | "ceil" } = {},
): number | null {
  if (!compareAtPrice) return null;
  const current = toAmount(price.amount);
  const compare = toAmount(compareAtPrice.amount);
  if (!Number.isFinite(current) || !Number.isFinite(compare) || compare <= current) return null;
  const raw = ((compare - current) / compare) * 100;
  const round = options.round ?? "nearest";
  if (round === "floor") return Math.floor(raw);
  if (round === "ceil") return Math.ceil(raw);
  return Math.round(raw);
}

export function isOnSale(
  price: Money,
  compareAtPrice: Money | null | undefined,
): boolean {
  return salePercent(price, compareAtPrice) !== null;
}

export interface PriceRangeLabelOptions extends FormatMoneyOptions {
  separator?: string;
}

/** Formats a range and collapses it to a single value when min equals max. */
export function formatPriceRange(
  min: Money,
  max: Money | null | undefined,
  options: PriceRangeLabelOptions = {},
): string {
  if (!max || compareMoney(min, max) === 0) return formatMoney(min, options);
  return `${formatMoney(min, options)}${options.separator ?? " – "}${formatMoney(max, options)}`;
}
