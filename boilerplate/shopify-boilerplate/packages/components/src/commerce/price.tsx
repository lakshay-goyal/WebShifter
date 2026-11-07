import { cva } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export type PriceVariant = "standard" | "compact" | "inline" | "hero" | "deal";
export type PriceState = "default" | "unavailable";

const priceVariants = cva("inline-flex flex-col items-start gap-1", {
  variants: {
    variant: {
      standard: "text-base text-[var(--ui-foreground)]",
      compact: "text-sm text-[var(--ui-foreground)]",
      inline: "inline-flex flex-row flex-wrap items-baseline gap-x-2 text-base text-[var(--ui-foreground)]",
      hero: "text-xl text-[var(--ui-foreground)]",
      deal: "text-base text-[var(--ui-sale)]",
    },
    state: {
      default: "",
      unavailable: "text-[var(--ui-muted-foreground)]",
    },
  },
  defaultVariants: { variant: "standard", state: "default" },
});

const currentVariants = cva("tabular-nums", {
  variants: {
    variant: {
      standard: "text-lg font-semibold",
      compact: "text-sm font-semibold",
      inline: "font-semibold",
      hero: "text-xl font-bold",
      deal: "font-bold",
    },
    state: {
      default: "",
      unavailable: "line-through decoration-[var(--ui-muted-foreground)]",
    },
  },
  defaultVariants: { variant: "standard", state: "default" },
});

export interface PriceProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Payable amount in the major currency unit. */
  amount: number;
  /** ISO 4217 code, default `USD`. */
  currency?: string;
  locale?: string | string[];
  /** Localised amount override supplied by the platform adapter. */
  formatted?: string;
  /** Real previously charged amount. Omit for products without a compare price. */
  compareAt?: number;
  /** Localised compare amount override. */
  compareAtFormatted?: string;
  /** Display-only discount wording, e.g. "20% off". */
  discountLabel?: string;
  savings?: ReactNode;
  emi?: ReactNode;
  note?: ReactNode;
  free?: boolean;
  freeLabel?: string;
  fromLabel?: string;
  variant?: PriceVariant;
  state?: PriceState;
}

function formatAmount(amount: number, currency: string, locale?: string | string[]): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
  }).format(amount);
}

export const Price = forwardRef<HTMLSpanElement, PriceProps>(
  (
    {
      className,
      amount,
      currency = "USD",
      locale,
      formatted,
      compareAt,
      compareAtFormatted,
      discountLabel,
      savings,
      emi,
      note,
      free = false,
      freeLabel = "Free",
      fromLabel,
      variant = "standard",
      state = "default",
      ...props
    },
    ref,
  ) => {
    const currentText = free ? freeLabel : (formatted ?? formatAmount(amount, currency, locale));
    const compareText =
      compareAt === undefined
        ? undefined
        : (compareAtFormatted ?? formatAmount(compareAt, currency, locale));

    const accessibleParts: string[] = [];
    if (state === "unavailable") {
      accessibleParts.push(`Unavailable price ${currentText}`);
    } else {
      if (fromLabel) accessibleParts.push(fromLabel);
      accessibleParts.push(
        compareAt === undefined ? currentText : `Sale price ${currentText}`,
      );
      if (compareText) accessibleParts.push(`Regular price ${compareText}`);
      if (discountLabel) accessibleParts.push(discountLabel);
    }

    return (
      <span
        ref={ref}
        data-slot="price"
        data-variant={variant}
        data-state={state}
        className={cn(priceVariants({ variant, state }), className)}
        {...props}
      >
        <span className="sr-only">{accessibleParts.join(". ")}</span>
        <span
          aria-hidden="true"
          data-slot="price-line"
          className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1"
        >
          {compareText ? (
            <s
              data-slot="price-compare"
              className="text-sm font-normal text-[var(--ui-muted-foreground)] no-underline line-through"
            >
              {compareText}
            </s>
          ) : null}
          <data
            data-slot="price-current"
            value={amount}
            className={cn(
              currentVariants({ variant, state }),
              free && state !== "unavailable" ? "text-[var(--ui-success)]" : "",
            )}
          >
            {fromLabel ? (
              <span data-slot="price-from" className="mr-1 font-normal text-[var(--ui-muted-foreground)]">
                {fromLabel}
              </span>
            ) : null}
            {currentText}
          </data>
          {discountLabel ? (
            <span
              data-slot="price-off"
              className={cn(
                "rounded-[var(--ui-radius-badge)] px-2 py-0.5 text-xs font-semibold",
                variant === "deal"
                  ? "bg-[var(--ui-sale)] text-[var(--ui-sale-foreground)]"
                  : "bg-[var(--ui-sale-subtle)] text-[var(--ui-sale)]",
              )}
            >
              {discountLabel}
            </span>
          ) : null}
        </span>
        {savings ? (
          <span
            data-slot="price-save"
            className="text-sm text-[var(--ui-sale)]"
          >
            {savings}
          </span>
        ) : null}
        {emi ? (
          <span
            data-slot="price-emi"
            className="text-sm text-[var(--ui-muted-foreground)]"
          >
            {emi}
          </span>
        ) : null}
        {note ? (
          <span
            data-slot="price-note"
            className="text-xs text-[var(--ui-muted-foreground)]"
          >
            {note}
          </span>
        ) : null}
      </span>
    );
  },
);
Price.displayName = "Price";

export { priceVariants };
