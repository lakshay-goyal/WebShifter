import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { buttonVariants } from "../actions";
import {
  CartItem,
  type CartItemImage,
  type CartItemOption,
  type CartItemState,
} from "../commerce";
import { EmptyState, Skeleton } from "../feedback";
import { ShoppingBag } from "../icons";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "../overlays";
import { cn } from "../lib/cn";

export type CartSummaryVariant = "panel" | "inline" | "drawer";

export interface CartSummaryLine {
  id: string;
  title: string;
  href?: string;
  image?: CartItemImage;
  options?: CartItemOption[] | ReactNode;
  quantity: number;
  /** Server-confirmed amount for this line. It is rendered as supplied. */
  price: ReactNode;
  state?: CartItemState;
  note?: ReactNode;
  delivery?: ReactNode;
  min?: number;
  max?: number;
  onQuantityChange?: (value: number) => void;
  onRemove?: () => void;
  removeLabel?: string;
  actions?: ReactNode;
}

export type CartSummaryLines = CartSummaryLine[] | ReactNode;

export interface CartSummaryProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: CartSummaryVariant;
  heading?: ReactNode;
  headingAs?: "h2" | "h3";
  lines: CartSummaryLines;
  subtotal?: ReactNode;
  discounts?: ReactNode;
  discountLabel?: ReactNode;
  /** `undefined` renders an honest "calculated at checkout" row; `null` omits it. */
  shipping?: ReactNode;
  shippingLabel?: ReactNode;
  /** `undefined` renders an honest "calculated at checkout" row; `null` omits it. */
  tax?: ReactNode;
  taxLabel?: ReactNode;
  /** `undefined` renders an honest "calculated at checkout" total; `null` omits it. */
  total?: ReactNode;
  totalLabel?: ReactNode;
  unknownShippingLabel?: ReactNode;
  unknownTaxLabel?: ReactNode;
  unknownTotalLabel?: ReactNode;
  checkoutHref?: string;
  checkoutLabel?: ReactNode;
  checkoutAction?: ReactNode;
  note?: ReactNode;
  emptyState?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  pending?: boolean;
  drawerTitle?: ReactNode;
  drawerTriggerLabel?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const summaryVariants = cva(
  "flex min-w-0 flex-col gap-5 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        panel:
          "rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 shadow-[var(--ui-shadow-sm)] sm:p-5",
        inline: "",
        drawer: "",
      },
    },
    defaultVariants: { variant: "panel" },
  },
);

function isLineArray(lines: CartSummaryLines): lines is CartSummaryLine[] {
  return (
    Array.isArray(lines) &&
    lines.every(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "id" in entry &&
        "title" in entry &&
        "quantity" in entry &&
        "price" in entry,
    )
  );
}

export const CartSummary = forwardRef<HTMLDivElement, CartSummaryProps>(
  (
    {
      className,
      variant = "panel",
      heading,
      headingAs = "h2",
      lines,
      subtotal,
      discounts,
      discountLabel,
      shipping,
      shippingLabel,
      tax,
      taxLabel,
      total,
      totalLabel,
      unknownShippingLabel,
      unknownTaxLabel,
      unknownTotalLabel,
      checkoutHref,
      checkoutLabel,
      checkoutAction,
      note,
      emptyState,
      loading = false,
      loadingLabel = "Loading cart",
      pending = false,
      drawerTitle,
      drawerTriggerLabel,
      open,
      defaultOpen,
      onOpenChange,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = `${generatedId}-heading`;
    const lineArray = isLineArray(lines) ? lines : null;
    const isEmpty = lines === null || lines === undefined || (lineArray !== null && lineArray.length === 0);
    const Heading = headingAs;
    const busy = loading || pending;

    const totalsRows: Array<{
      key: string;
      label: ReactNode;
      value: ReactNode;
      total?: boolean;
    }> = [];

    if (subtotal !== undefined && subtotal !== null) {
      totalsRows.push({
        key: "subtotal",
        label: "Subtotal",
        value: subtotal,
      });
    }

    if (discounts !== undefined && discounts !== null) {
      totalsRows.push({
        key: "discounts",
        label: discountLabel ?? "Discounts",
        value: discounts,
      });
    }

    if (shipping !== null) {
      totalsRows.push({
        key: "shipping",
        label: shippingLabel ?? "Shipping",
        value:
          shipping === undefined ? (
            <span className="text-[var(--ui-muted-foreground)]">
              {unknownShippingLabel ?? "Calculated at checkout"}
            </span>
          ) : (
            shipping
          ),
      });
    }

    if (tax !== null) {
      totalsRows.push({
        key: "tax",
        label: taxLabel ?? "Tax",
        value:
          tax === undefined ? (
            <span className="text-[var(--ui-muted-foreground)]">
              {unknownTaxLabel ?? "Calculated at checkout"}
            </span>
          ) : (
            tax
          ),
      });
    }

    if (total !== null) {
      totalsRows.push({
        key: "total",
        label: totalLabel ?? "Total",
        value:
          total === undefined ? (
            <span className="text-[var(--ui-muted-foreground)]">
              {unknownTotalLabel ?? "Calculated at checkout"}
            </span>
          ) : (
            total
          ),
        total: true,
      });
    }

    const renderLines = () => {
      if (!isLineArray(lines)) {
        return <div data-slot="cart-summary-lines">{lines}</div>;
      }
      return (
        <ul data-slot="cart-summary-lines" className="m-0 flex list-none flex-col p-0">
          {lines.map((line) => (
            <CartItem
              key={line.id}
              variant={variant === "inline" ? "compact" : "row"}
              lineKey={line.id}
              title={line.title}
              href={line.href}
              image={line.image}
              options={line.options}
              quantity={line.quantity}
              min={line.min}
              max={line.max}
              state={line.state}
              note={line.note}
              delivery={line.delivery}
              lineTotal={line.price}
              onQuantityChange={line.onQuantityChange}
              onRemove={line.onRemove}
              removeLabel={line.removeLabel}
              actions={line.actions}
            />
          ))}
        </ul>
      );
    };

    const renderTotals = () => {
      if (totalsRows.length === 0) return null;
      return (
        <dl
          data-slot="cart-summary-totals"
          className="m-0 flex min-w-0 flex-col gap-2 border-t border-[var(--ui-border)] pt-4 text-sm"
        >
          {totalsRows.map((row) => (
            <div
              key={row.key}
              data-slot="cart-summary-total-row"
              data-row={row.key}
              className={cn(
                "flex min-w-0 items-baseline justify-between gap-3",
                row.total && "border-t border-[var(--ui-border)] pt-2 text-base font-semibold",
              )}
            >
              <dt className="min-w-0">{row.label}</dt>
              <dd className="m-0 shrink-0 text-end tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      );
    };

    const renderCheckout = () => {
      if (isEmpty || loading) return null;
      if (checkoutAction) return checkoutAction;
      if (!checkoutHref) return null;
      const disabled = pending;
      return (
        <a
          data-slot="cart-summary-checkout"
          href={checkoutHref}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : undefined}
          onClick={(event) => {
            if (disabled) event.preventDefault();
          }}
          className={cn(
            buttonVariants({ variant: "primary", size: "lg", block: true }),
            disabled && "pointer-events-none opacity-50",
          )}
        >
          {checkoutLabel ?? "Checkout"}
        </a>
      );
    };

    const renderFooter = () => {
      if (loading) return null;
      const checkout = renderCheckout();
      if (!note && !checkout) return null;
      return (
        <div data-slot="cart-summary-footer" className="flex min-w-0 flex-col gap-3">
          {note ? (
            <p
              data-slot="cart-summary-note"
              className="m-0 text-xs text-[var(--ui-muted-foreground)]"
            >
              {note}
            </p>
          ) : null}
          {checkout}
        </div>
      );
    };

    const renderBody = (includeFooter: boolean) => (
      <div data-slot="cart-summary-body" className="flex min-w-0 flex-col gap-5">
        {loading ? (
          <div
            data-slot="cart-summary-loading"
            aria-busy="true"
            className="flex flex-col gap-3"
          >
            <span role="status" className="sr-only">
              {loadingLabel}
            </span>
            <Skeleton variant="row" />
            <Skeleton variant="row" />
            <Skeleton variant="row" />
          </div>
        ) : isEmpty ? (
          <div data-slot="cart-summary-empty">
            {emptyState ?? (
              <EmptyState
                variant={variant === "inline" ? "plain" : "panel"}
                icon={<ShoppingBag />}
                title="Your cart is empty"
                titleAs="h3"
              />
            )}
          </div>
        ) : (
          <>
            {renderLines()}
            {renderTotals()}
          </>
        )}
        {includeFooter ? renderFooter() : null}
      </div>
    );

    if (variant === "drawer") {
      const drawerFooter = renderFooter();
      return (
        <div
          ref={ref}
          data-slot="cart-summary"
          data-variant={variant}
          aria-busy={busy || undefined}
          className={cn(summaryVariants({ variant }), className)}
          {...props}
        >
          <Drawer
            variant="cart"
            open={open}
            defaultOpen={defaultOpen}
            onOpenChange={onOpenChange}
          >
            <DrawerTrigger className="min-h-11">
              <ShoppingBag className="size-4" aria-hidden="true" />
              {drawerTriggerLabel ?? "Cart"}
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <div className="min-w-0">
                  <DrawerTitle>{drawerTitle ?? heading ?? "Cart"}</DrawerTitle>
                  <DrawerDescription className="sr-only">
                    Cart lines, totals and checkout.
                  </DrawerDescription>
                </div>
              </DrawerHeader>
              <div className="pt-4">{renderBody(false)}</div>
              {drawerFooter ? <DrawerFooter>{drawerFooter}</DrawerFooter> : null}
            </DrawerContent>
          </Drawer>
        </div>
      );
    }

    return (
      <section
        ref={ref}
        data-slot="cart-summary"
        data-variant={variant}
        aria-labelledby={heading ? headingId : undefined}
        aria-label={heading ? undefined : "Cart summary"}
        aria-busy={busy || undefined}
        className={cn(summaryVariants({ variant }), className)}
        {...props}
      >
        {heading ? (
          <Heading
            id={headingId}
            className="m-0 text-lg font-semibold text-[var(--ui-foreground)]"
          >
            {heading}
          </Heading>
        ) : null}
        {renderBody(true)}
      </section>
    );
  },
);

CartSummary.displayName = "CartSummary";
