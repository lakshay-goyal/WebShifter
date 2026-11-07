import {
  buildCheckoutUrl,
  cartSubtotal,
  cartTotalQuantity,
  getCheckoutIssues,
  getFreeShippingProgress,
  type CartLike,
  type CheckoutReadinessOptions,
  type CheckoutUrlParams,
  type FreeShippingProgress as FreeShippingProgressData,
  type Money,
} from "@agency/commerce-core";

export {
  buildCartPermalink,
  buildCheckoutUrl,
  getCheckoutIssues,
  getCheckoutSteps,
  isCheckoutReady,
  isCheckoutUrl,
  type CheckoutStep,
  type CheckoutUrlParams,
} from "@agency/commerce-core";

/**
 * Parse an environment/CMS string into a Money value. Invalid or empty values
 * return `null` so a missing free-shipping campaign never invents a threshold.
 */
export function parseMoneyAmount(
  value: string | number | null | undefined,
  currencyCode: string,
): Money | null {
  if (value === undefined || value === null || value === "") return null;
  const amount = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return { amount: String(amount), currencyCode };
}

export interface CartCheckoutState {
  itemCount: number;
  subtotal: Money | null;
  total: Money | null;
  checkoutHref: string | null;
  issues: ReturnType<typeof getCheckoutIssues>;
  ready: boolean;
  freeShipping: FreeShippingProgressData | null;
}

export function getCartCheckoutState(
  cart: Pick<CartLike, "lines" | "checkoutUrl" | "cost" | "totalQuantity" | "discountCodes">,
  options: {
    freeShippingThreshold?: Money | null;
    checkoutParams?: CheckoutUrlParams;
    readiness?: CheckoutReadinessOptions;
  } = {},
): CartCheckoutState {
  const issues = getCheckoutIssues(cart, options.readiness);
  const subtotal = cartSubtotal(cart);
  const total = cart.cost?.totalAmount ?? subtotal;
  const discountCodes =
    options.checkoutParams?.discountCodes ??
    cart.discountCodes?.filter((code) => code.applicable !== false).map((code) => code.code);

  return {
    itemCount: cartTotalQuantity(cart),
    subtotal,
    total,
    checkoutHref: buildCheckoutUrl(cart.checkoutUrl, {
      ...options.checkoutParams,
      discountCodes,
    }),
    issues,
    ready: issues.length === 0,
    freeShipping:
      subtotal && options.freeShippingThreshold
        ? getFreeShippingProgress(subtotal, options.freeShippingThreshold)
        : null,
  };
}
