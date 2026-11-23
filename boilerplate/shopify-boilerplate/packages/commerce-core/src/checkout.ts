import { getCartLines, validateCart, type CartIssue } from "./cart";
import type { CartAttribute, CartLike } from "./types";

export interface CheckoutUrlParams {
  discountCodes?: readonly string[];
  attributes?: readonly CartAttribute[];
  locale?: string;
  country?: string;
  returnTo?: string;
}

export interface CheckoutIssue extends CartIssue {}

export interface CheckoutReadinessOptions {
  requireLines?: boolean;
  requireCheckoutUrl?: boolean;
  maxQuantity?: number;
  allowUnavailableLines?: boolean;
}

export interface CartPermalinkItem {
  /** GID (`gid://shopify/ProductVariant/123`) or the numeric variant ID. */
  variantId: string;
  quantity: number;
}

export interface CartPermalinkOptions {
  storeDomain: string;
  items: readonly CartPermalinkItem[];
  discount?: string;
  attributes?: readonly CartAttribute[];
  locale?: string;
  /** Defaults to `/cart`; pass a custom path or `false` to omit the prefix. */
  path?: string | boolean;
}

export interface CheckoutStep {
  id: string;
  label: string;
  href?: string;
}

const CHECKOUT_HOSTS = new Set(["checkout.shopify.com", "shop.app"]);

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isCheckoutUrl(value: string | null | undefined): value is string {
  if (!value || !isWebUrl(value)) return false;
  const url = new URL(value);
  return url.pathname.includes("checkout") || CHECKOUT_HOSTS.has(url.hostname);
}

/**
 * Appends locale, discount and cart attributes to a Shopify checkout URL.
 * Existing params are preserved; repeated discounts are appended in order.
 */
export function buildCheckoutUrl(
  baseUrl: string | null | undefined,
  params: CheckoutUrlParams = {},
): string | null {
  if (!baseUrl || !isWebUrl(baseUrl)) return null;

  const url = new URL(baseUrl);
  if (params.locale) url.searchParams.set("locale", params.locale);
  if (params.country) url.searchParams.set("country", params.country);
  if (params.returnTo) url.searchParams.set("return_to", params.returnTo);

  for (const code of params.discountCodes ?? []) {
    if (code.trim()) url.searchParams.append("discount", code.trim());
  }

  for (const attribute of params.attributes ?? []) {
    if (attribute.value === undefined || attribute.value === null) continue;
    url.searchParams.set(`attributes[${attribute.key}]`, attribute.value);
  }

  return url.toString();
}

export function toLegacyResourceId(id: string): string {
  const match = /(\d+)$/.exec(id.trim());
  return match?.[1] ?? id.trim();
}

/**
 * Builds a no-JS cart permalink. Useful for landing pages, email and
 * environments where the Storefront cart handler is unavailable.
 */
export function buildCartPermalink(options: CartPermalinkOptions): string | null {
  const domain = options.storeDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!/^[a-z0-9][a-z0-9.-]*$/i.test(domain)) return null;
  if (options.items.length === 0) return null;
  const path =
    options.path === false ? "" : typeof options.path === "string" ? options.path : "/cart";
  const parts = options.items
    .map((item) => {
      const id = toLegacyResourceId(item.variantId);
      return /^\d+$/.test(id) && item.quantity > 0 ? `${id}:${Math.trunc(item.quantity)}` : null;
    })
    .filter((part): part is string => part !== null);
  if (parts.length === 0) return null;

  const url = new URL(`https://${domain}${path}/${parts.join(",")}`);
  if (options.discount) url.searchParams.set("discount", options.discount.trim());
  if (options.locale) url.searchParams.set("locale", options.locale);
  for (const attribute of options.attributes ?? []) {
    if (attribute.value === undefined || attribute.value === null) continue;
    url.searchParams.set(`attributes[${attribute.key}]`, attribute.value);
  }
  return url.toString();
}

/** Honest readiness check: never fabricates a checkout URL or a paid order. */
export function getCheckoutIssues(
  cart: Pick<CartLike, "lines" | "checkoutUrl">,
  options: CheckoutReadinessOptions = {},
): CheckoutIssue[] {
  return validateCart(cart, {
    requireLines: options.requireLines ?? true,
    requireCheckoutUrl: options.requireCheckoutUrl ?? true,
    maxQuantity: options.maxQuantity,
    allowUnavailableLines: options.allowUnavailableLines,
    messages: {
      empty: "Add at least one item before checking out.",
    },
  });
}

export function isCheckoutReady(
  cart: Pick<CartLike, "lines" | "checkoutUrl">,
  options: CheckoutReadinessOptions = {},
): boolean {
  return getCheckoutIssues(cart, options).length === 0;
}

export function getCheckoutLineCount(cart: Pick<CartLike, "lines">): number {
  return getCartLines(cart).reduce((total, line) => total + line.quantity, 0);
}

/**
 * Returns the visible checkout stages. Labels are caller-supplied so the same
 * helper serves single-page, three-step and express-checkout presentations.
 */
export function getCheckoutSteps(options: {
  labels?: Partial<Record<"cart" | "information" | "shipping" | "payment" | "confirmation", string>>;
  include?: readonly ("cart" | "information" | "shipping" | "payment" | "confirmation")[];
  hrefs?: Partial<Record<"cart" | "information" | "shipping" | "payment" | "confirmation", string>>;
} = {}): CheckoutStep[] {
  const defaults = {
    cart: "Cart",
    information: "Information",
    shipping: "Shipping",
    payment: "Payment",
    confirmation: "Confirmation",
  } as const;
  const ids = options.include ?? (["cart", "information", "shipping", "payment", "confirmation"] as const);
  return ids.map((id) => ({
    id,
    label: options.labels?.[id] ?? defaults[id],
    href: options.hrefs?.[id],
  }));
}
