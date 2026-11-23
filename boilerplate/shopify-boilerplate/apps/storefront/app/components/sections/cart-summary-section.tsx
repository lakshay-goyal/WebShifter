import {
  cartLineTotal,
  formatMoney,
  getCartLines,
  type CartLike,
  type CartLineLike,
} from "@agency/commerce-core";
import { CartSummary, cn } from "@agency/components";
import type { ReactNode } from "react";

import { getCartCheckoutState } from "~/lib/checkout";

import { FreeShippingProgress } from "./free-shipping-progress";

export interface CartSummarySectionProps {
  cart: CartLike;
  variant?: "panel" | "inline" | "drawer";
  heading?: ReactNode;
  headingAs?: "h2" | "h3";
  checkoutHref?: string | null;
  checkoutLabel?: ReactNode;
  checkoutAction?: ReactNode;
  note?: ReactNode;
  emptyState?: ReactNode;
  loading?: boolean;
  pending?: boolean;
  freeShippingThreshold?: { amount: string; currencyCode: string } | null;
  freeShippingLabel?: ReactNode;
  showShipping?: boolean;
  showTax?: boolean;
  showTotal?: boolean;
  locale?: string | readonly string[];
  className?: string;
}

function lineTitle(line: CartLineLike): string {
  return (
    line.merchandise.product?.title?.trim() ||
    line.merchandise.title?.trim() ||
    "Item"
  );
}

/**
 * Adapter from a normalized cart to the shared `CartSummary` pattern. It keeps
 * line mapping, totals and free-shipping progress driven by shared logic.
 */
export function CartSummarySection({
  cart,
  variant = "panel",
  heading,
  headingAs,
  checkoutHref,
  checkoutLabel,
  checkoutAction,
  note,
  emptyState,
  loading = false,
  pending = false,
  freeShippingThreshold,
  freeShippingLabel,
  showShipping = false,
  showTax = false,
  showTotal = true,
  locale,
  className,
}: CartSummarySectionProps) {
  const lines = getCartLines(cart);
  const checkoutState = getCartCheckoutState(cart, { freeShippingThreshold });
  const subtotal = checkoutState.subtotal;
  const total = checkoutState.total;

  const mappedLines = lines.map((line) => {
    const lineTotal = cartLineTotal(line);
    const productHandle = line.merchandise.product?.handle;
    return {
      id: line.id,
      title: lineTitle(line),
      href: productHandle ? `/products/${productHandle}` : undefined,
      image: line.merchandise.image
        ? {
            src: line.merchandise.image.url,
            alt: line.merchandise.image.altText ?? lineTitle(line),
          }
        : undefined,
      options: line.merchandise.selectedOptions?.map((option) => ({
        label: option.name,
        value: option.value,
      })),
      quantity: line.quantity,
      price: lineTotal ? formatMoney(lineTotal, { locale }) : "—",
      state:
        line.merchandise.availableForSale === false
          ? ("unavailable" as const)
          : ("default" as const),
    };
  });

  const progress =
    subtotal && freeShippingThreshold ? (
      <FreeShippingProgress
        subtotal={subtotal}
        threshold={freeShippingThreshold}
        label={freeShippingLabel}
        locale={locale}
        className="pb-2"
      />
    ) : null;

  const combinedNote =
    progress || note ? (
      <div className="flex flex-col gap-3">
        {progress}
        {note}
      </div>
    ) : undefined;

  return (
    <CartSummary
      variant={variant}
      heading={heading}
      headingAs={headingAs}
      lines={mappedLines}
      subtotal={subtotal ? formatMoney(subtotal, { locale }) : undefined}
      shipping={showShipping ? undefined : null}
      tax={showTax ? undefined : null}
      total={showTotal && total ? formatMoney(total, { locale }) : undefined}
      checkoutHref={checkoutHref ?? (checkoutState.checkoutHref ? "/email-automation/checkout" : undefined)}
      checkoutLabel={checkoutLabel}
      checkoutAction={checkoutAction}
      note={combinedNote}
      emptyState={emptyState}
      loading={loading}
      pending={pending}
      className={cn(className)}
    />
  );
}
