import {
  addMoney,
  compareMoney,
  multiplyMoney,
  roundMoney,
  sumMoney,
  toAmount,
} from "./money";
import type {
  CartAttribute,
  CartLineLike,
  CartLike,
  CartLineMerchandise,
  Money,
} from "./types";

export const DEFAULT_MAX_LINE_QUANTITY = 99;

export type CartIssueCode =
  | "empty"
  | "missing-checkout"
  | "out-of-stock"
  | "quantity-limit"
  | "unavailable-line"
  | "invalid-discount";

export interface CartIssue {
  code: CartIssueCode;
  message: string;
  lineId?: string;
}

export interface CartValidationOptions {
  requireLines?: boolean;
  requireCheckoutUrl?: boolean;
  maxQuantity?: number;
  allowUnavailableLines?: boolean;
  messages?: Partial<Record<CartIssueCode, string>>;
}

export interface AddCartLineInput {
  id?: string;
  quantity: number;
  merchandise: CartLineMerchandise;
  attributes?: readonly CartAttribute[];
  cost?: CartLineLike["cost"];
}

export interface UpsertCartLineOptions {
  maxQuantity?: number;
  mergeAttributes?: boolean;
  idFactory?: (input: AddCartLineInput, attributesSignature: string) => string;
}

const DEFAULT_CART_MESSAGES: Record<CartIssueCode, string> = {
  empty: "Your cart is empty.",
  "missing-checkout": "Checkout is not available for this cart.",
  "out-of-stock": "An item in your cart is no longer available.",
  "quantity-limit": "One or more quantities exceed the allowed limit.",
  "unavailable-line": "An item in your cart cannot be purchased.",
  "invalid-discount": "This discount code cannot be applied.",
};

export function getCartLines(cart: Pick<CartLike, "lines">): readonly CartLineLike[] {
  const lines = cart.lines;
  return "nodes" in lines ? lines.nodes : lines;
}

export function cartTotalQuantity(cart: Pick<CartLike, "totalQuantity" | "lines">): number {
  if (typeof cart.totalQuantity === "number") return cart.totalQuantity;
  return getCartLines(cart).reduce((total, line) => total + line.quantity, 0);
}

export function cartLineUnitPrice(line: CartLineLike): Money | null {
  if (line.cost?.amountPerQuantity) return line.cost.amountPerQuantity;
  if (line.merchandise.price) return line.merchandise.price;
  if (line.cost?.totalAmount && line.quantity > 0) {
    return {
      amount: String(toAmount(line.cost.totalAmount.amount) / line.quantity),
      currencyCode: line.cost.totalAmount.currencyCode,
    };
  }
  return null;
}

export function cartLineTotal(line: CartLineLike): Money | null {
  if (line.cost?.totalAmount) return line.cost.totalAmount;
  const unit = cartLineUnitPrice(line);
  return unit ? multiplyMoney(unit, line.quantity) : null;
}

export function cartSubtotal(cart: Pick<CartLike, "lines" | "cost">): Money | null {
  if (cart.cost?.subtotalAmount) return cart.cost.subtotalAmount;

  const totals = getCartLines(cart)
    .map(cartLineTotal)
    .filter((money): money is Money => money !== null);
  if (totals.length === 0) return null;
  return sumMoney(totals);
}

export function getAttributeSignature(attributes: readonly CartAttribute[] = []): string {
  return [...attributes]
    .filter((attribute) => attribute.value !== undefined && attribute.value !== null)
    .map((attribute) => `${attribute.key}=${attribute.value}`)
    .sort()
    .join("&");
}

export function findCartLine(
  lines: readonly CartLineLike[],
  match: { id?: string; merchandiseId?: string; attributes?: readonly CartAttribute[] },
  options: { matchAttributes?: boolean } = {},
): CartLineLike | undefined {
  if (match.id) return lines.find((line) => line.id === match.id);
  if (!match.merchandiseId) return undefined;

  const signature = getAttributeSignature(match.attributes);
  return lines.find((line) => {
    if (line.merchandise.id !== match.merchandiseId) return false;
    if (!options.matchAttributes) return true;
    return getAttributeSignature(line.attributes ?? []) === signature;
  });
}

/**
 * Adds a line or increments an existing equivalent line. Pure and immutable so
 * it can back either an optimistic client cart or a server-side cart adapter.
 */
export function upsertCartLine(
  lines: readonly CartLineLike[],
  input: AddCartLineInput,
  options: UpsertCartLineOptions = {},
): readonly CartLineLike[] {
  const maxQuantity = options.maxQuantity ?? DEFAULT_MAX_LINE_QUANTITY;
  const mergeAttributes = options.mergeAttributes ?? true;
  const attributes = input.attributes ?? [];
  const signature = getAttributeSignature(attributes);
  const existing = findCartLine(
    lines,
    {
      id: input.id,
      merchandiseId: input.merchandise.id,
      attributes,
    },
    { matchAttributes: mergeAttributes },
  );
  const nextQuantity = Math.min(
    maxQuantity,
    Math.max(0, (existing?.quantity ?? 0) + Math.max(0, input.quantity)),
  );

  if (existing) {
    return lines.map((line) =>
      line.id === existing.id ? { ...line, quantity: nextQuantity } : line,
    );
  }

  const id =
    input.id ??
    options.idFactory?.(input, signature) ??
    `line:${input.merchandise.id}:${signature}`;

  return [
    ...lines,
    {
      id,
      quantity: nextQuantity,
      merchandise: input.merchandise,
      attributes,
      cost: input.cost ?? null,
    },
  ];
}

export function setCartLineQuantity(
  lines: readonly CartLineLike[],
  lineId: string,
  quantity: number,
  options: { maxQuantity?: number; minQuantity?: number } = {},
): readonly CartLineLike[] {
  const maxQuantity = options.maxQuantity ?? DEFAULT_MAX_LINE_QUANTITY;
  const minQuantity = options.minQuantity ?? 0;
  const next = Math.min(maxQuantity, Math.max(minQuantity, Math.trunc(quantity)));
  if (next <= 0) return lines.filter((line) => line.id !== lineId);
  return lines.map((line) => (line.id === lineId ? { ...line, quantity: next } : line));
}

export function removeCartLine(
  lines: readonly CartLineLike[],
  lineId: string,
): readonly CartLineLike[] {
  return lines.filter((line) => line.id !== lineId);
}

export function validateCart(
  cart: Pick<CartLike, "lines" | "checkoutUrl">,
  options: CartValidationOptions = {},
): CartIssue[] {
  const lines = getCartLines(cart);
  const issues: CartIssue[] = [];
  const labels = { ...DEFAULT_CART_MESSAGES, ...options.messages };
  const maxQuantity = options.maxQuantity ?? DEFAULT_MAX_LINE_QUANTITY;

  if ((options.requireLines ?? true) && lines.length === 0) {
    issues.push({ code: "empty", message: labels.empty });
  }

  if (options.requireCheckoutUrl && !cart.checkoutUrl) {
    issues.push({ code: "missing-checkout", message: labels["missing-checkout"] });
  }

  for (const line of lines) {
    if (line.merchandise.availableForSale === false && !options.allowUnavailableLines) {
      issues.push({
        code: "out-of-stock",
        message: labels["out-of-stock"],
        lineId: line.id,
      });
    }
    if (line.quantity > maxQuantity) {
      issues.push({
        code: "quantity-limit",
        message: labels["quantity-limit"],
        lineId: line.id,
      });
    }
    if (line.quantity <= 0) {
      issues.push({
        code: "unavailable-line",
        message: labels["unavailable-line"],
        lineId: line.id,
      });
    }
  }

  return issues;
}

export function normalizeDiscountCode(code: string): string {
  return code.trim().toUpperCase();
}

export function addDiscountCode(
  codes: readonly string[],
  code: string,
  options: { limit?: number; caseSensitive?: boolean } = {},
): readonly string[] {
  const normalized = options.caseSensitive ? code.trim() : normalizeDiscountCode(code);
  if (!normalized) return codes;
  const exists = codes.some((candidate) =>
    options.caseSensitive
      ? candidate === normalized
      : normalizeDiscountCode(candidate) === normalized,
  );
  if (exists) return codes;
  const limit = options.limit ?? 1;
  return [...codes, normalized].slice(-Math.max(0, limit));
}

export function removeDiscountCode(
  codes: readonly string[],
  code: string,
  options: { caseSensitive?: boolean } = {},
): readonly string[] {
  return codes.filter((candidate) =>
    options.caseSensitive
      ? candidate !== code
      : normalizeDiscountCode(candidate) !== normalizeDiscountCode(code),
  );
}

export interface FreeShippingProgress {
  subtotal: Money;
  threshold: Money;
  qualified: boolean;
  remaining: Money | null;
  percentage: number;
}

/**
 * Progress toward a configurable free-shipping threshold. The threshold is
 * always supplied by the caller (market, campaign, customer tag, etc.).
 */
export function getFreeShippingProgress(
  subtotal: Money,
  threshold: Money,
  options: { maxPercentage?: number } = {},
): FreeShippingProgress {
  const maxPercentage = options.maxPercentage ?? 100;
  if (compareMoney(subtotal, threshold) >= 0) {
    return {
      subtotal,
      threshold,
      qualified: true,
      remaining: null,
      percentage: maxPercentage,
    };
  }

  const remaining: Money = {
    amount: String(
      roundMoney(
        toAmount(threshold.amount) - toAmount(subtotal.amount),
        threshold.currencyCode,
      ),
    ),
    currencyCode: threshold.currencyCode,
  };
  const raw = (toAmount(subtotal.amount) / toAmount(threshold.amount)) * maxPercentage;
  return {
    subtotal,
    threshold,
    qualified: false,
    remaining,
    percentage: Number.isFinite(raw)
      ? Math.min(maxPercentage, Math.max(0, raw))
      : 0,
  };
}

/** Convenience for merging a server cart with an optimistic local cart. */
export function mergeCartLines(
  base: readonly CartLineLike[],
  optimistic: readonly CartLineLike[],
): readonly CartLineLike[] {
  const merged = new Map(base.map((line) => [line.id, line]));
  for (const line of optimistic) merged.set(line.id, line);
  return [...merged.values()];
}

export function addCartSubtotals(a: Money | null, b: Money | null): Money | null {
  if (!a) return b;
  if (!b) return a;
  return addMoney(a, b);
}
