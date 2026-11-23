import {
  Alert,
  Badge,
  Button,
  CartItem,
  EmptyState,
  IconButton,
  Minus,
  Plus,
  Price,
  Skeleton,
  Trash,
  X,
} from "@agency/components";
import { ShopPayButton } from "@shopify/hydrogen/react";
import { useEffect, useMemo, useState, type SubmitEvent } from "react";

import { useCart, useCartForm } from "~/lib/cart";
import { closeCartDrawer, configureOpenCartAction, CART_DRAWER_ID } from "~/lib/cart-drawer";
import { formatPrice, type Money } from "~/lib/money";

import { publishCartViewed } from "./AnalyticsTrackers";
import { FreeShippingProgress } from "./sections/free-shipping-progress";
import { ButtonAnchor } from "./ui";

function CartErrorBanner() {
  const errors = useCart((state) => state.errors);
  const [dismissedAt, setDismissedAt] = useState(0);
  const messages = useMemo(() => {
    const lines = [...errors.lines.values()].flatMap((group) => group.userErrors);
    return [...errors.network, ...errors.cart.userErrors, ...lines].map((error) => error.message);
  }, [errors]);

  if (messages.length === 0 || errors.lastUpdatedAt <= dismissedAt) return null;

  return (
    <Alert
      variant="soft"
      tone="danger"
      dismissible
      dismissLabel="Dismiss cart error"
      onDismiss={() => setDismissedAt(errors.lastUpdatedAt)}
      className="mx-4 mb-2"
    >
      <div className="grid gap-1">
        {messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
    </Alert>
  );
}

function hasPendingCost(pending: {
  cost?: boolean;
  discountCodes: Set<string>;
  lines: Set<string>;
}): boolean {
  return pending.cost ?? (pending.lines.size > 0 || pending.discountCodes.size > 0);
}

function useCartStatusMessage(): string {
  const pending = useCart((state) => state.pending);
  const revalidating = useCart((state) => "revalidating" in state && state.revalidating === true);
  const networkErrors = useCart((state) => state.errors.network);
  const isPending = hasPendingCost(pending) || revalidating;
  const [sawPending, setSawPending] = useState(false);

  useEffect(() => {
    if (isPending) setSawPending(true);
  }, [isPending]);

  if (isPending) return "Updating cart totals";
  if (sawPending && networkErrors.length === 0) return "Cart totals updated";
  return "";
}

type CartLineView = {
  id: string;
  quantity: number;
  cost: { totalAmount: { amount: string; currencyCode: string } };
  attributes?: Array<{ key: string; value: string | null }>;
  merchandise?: {
    title?: string | null;
    selectedOptions?: Array<{ name: string; value: string }> | null;
    image?: { url: string; altText?: string | null } | null;
    product?: { title?: string | null; handle?: string | null } | null;
  } | null;
};

export function CartLineItem({
  line,
  emptyCartFocusId,
}: {
  line: CartLineView;
  emptyCartFocusId: string;
}) {
  const { formProps, register } = useCartForm();
  const pendingLines = useCart((state) => state.pending.lines);
  const lineError = useCart((state) => state.errors.lines.get(line.id));
  const merchandise = line.merchandise;
  const product = merchandise?.product;
  const pending = pendingLines.has(line.id);
  const failed = Boolean(lineError?.userErrors.length);
  const optionText = merchandise?.selectedOptions
    ?.map((option: { name: string; value: string }) => option.value)
    .join(" / ");
  const errorId = `cart-line-error-${line.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

  const moveFocusBeforeRemoval = (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    if (!form.contains(document.activeElement)) return;
    const intent = event.nativeEvent.submitter?.getAttribute("value");
    const quantity = new FormData(form).get("quantity");
    const removesLine =
      intent === "remove" ||
      (intent === "decrease" && line.quantity <= 1) ||
      (intent === "set" && Number(quantity) <= 0);
    if (!removesLine) return;

    const item = form.closest("li");
    const neighbour = item?.nextElementSibling ?? item?.previousElementSibling;
    const selector = intent === "set" ? 'input[name="quantity"]' : `button[value="${intent}"]`;
    const target =
      neighbour?.querySelector<HTMLElement>(selector) ?? document.getElementById(emptyCartFocusId);
    target?.focus();
  };

  return (
    <CartItem
      variant="row"
      state={failed ? "failed" : pending ? "updating" : "default"}
      lineKey={line.id}
      title={product?.title ?? merchandise?.title ?? "Product"}
      href={product?.handle ? `/products/${product.handle}` : undefined}
      image={
        merchandise?.image
          ? {
              src: merchandise.image.url,
              alt: merchandise.image.altText ?? product?.title ?? merchandise.title ?? "",
            }
          : undefined
      }
      options={merchandise?.selectedOptions?.map((option) => ({
        label: option.name,
        value: option.value,
      }))}
      note={
        line.attributes
          ?.filter((attr) => !attr.key.startsWith("_") && attr.value != null)
          .map((attr) => `${attr.key}: ${attr.value}`)
          .join(" · ") || undefined
      }
      lineTotal={
        <Price
          variant="compact"
          amount={Number.parseFloat(line.cost.totalAmount.amount)}
          formatted={formatPrice(line.cost.totalAmount)}
        />
      }
      errorMessage={lineError?.userErrors[0]?.message}
      quantitySlot={
        <form
          {...formProps({ beforeSubmit: moveFocusBeforeRemoval })}
          className="flex items-center gap-2"
        >
          <button {...register("set")} />
          <input type="hidden" {...register("lineId", { value: line.id })} />
          <div
            className="quantity-selector-outlined rounded-input inline-flex items-center"
            aria-busy={pending || undefined}
          >
            <Button
              type="submit"
              variant="ghost"
              size="md"
              iconOnly
              {...register("decrease")}
              className="text-on-surface-secondary hover:text-on-surface motion-safe:active:scale-[0.90]"
              aria-label={`Decrease quantity for ${product?.title ?? merchandise?.title ?? "item"}`}
            >
              <Minus className="size-4" aria-hidden="true" />
            </Button>
            <input
              {...register("quantity", { value: line.quantity, interactive: true })}
              className={`number-reset text-on-surface h-11 w-12 rounded-none border-0 bg-transparent p-0 text-center text-sm ${pending ? "opacity-50" : ""}`}
              aria-label="Quantity"
              aria-describedby={failed ? errorId : undefined}
              aria-invalid={failed ? true : undefined}
            />
            <Button
              type="submit"
              variant="ghost"
              size="md"
              iconOnly
              {...register("increase")}
              className="text-on-surface-secondary hover:text-on-surface motion-safe:active:scale-[0.90]"
              aria-label={`Increase quantity for ${product?.title ?? merchandise?.title ?? "item"}`}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <Button
            type="submit"
            variant="ghost"
            size="md"
            iconOnly
            {...register("remove")}
            className="text-on-surface-secondary hover:text-on-surface motion-safe:active:scale-[0.90]"
            aria-label={`Remove ${product?.title ?? merchandise?.title ?? "item"}`}
          >
            <Trash className="size-5" aria-hidden="true" />
          </Button>
        </form>
      }
    />
  );
}

function CartLines() {
  const loading = useCart((state) => state.loading);
  const lines = useCart((state) => state.data.lines.nodes);

  if (loading) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <span role="status" className="sr-only">
          Loading cart
        </span>
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        variant="plain"
        title="Your cart is empty"
        description="Looks like you haven't added anything to your cart yet."
        className="h-full justify-center"
      />
    );
  }

  return (
    <ul role="list" className="divide-border -mt-4 divide-y">
      {lines.map((line) => (
        <CartLineItem key={line.id} line={line} emptyCartFocusId="cart-drawer-title" />
      ))}
    </ul>
  );
}

function CartFooter({ freeShippingThreshold }: { freeShippingThreshold?: Money | null }) {
  const cart = useCart((state) => state.data);
  const pending = useCart((state) => state.pending);
  const revalidating = useCart((state) => "revalidating" in state && state.revalidating === true);
  const hasLines = cart.lines.nodes.length > 0;
  const isPending = hasPendingCost(pending) || revalidating;

  if (!hasLines) return null;

  return (
    <div className="border-border shrink-0 border-t p-4">
      <div className="flex flex-col gap-3">
        {freeShippingThreshold && cart.cost.subtotalAmount ? (
          <FreeShippingProgress
            subtotal={cart.cost.subtotalAmount}
            threshold={freeShippingThreshold}
            className="pb-1"
          />
        ) : null}
        <div className="flex items-center justify-between" aria-busy={isPending}>
          <span className="text-on-surface text-sm font-medium">
            Estimated total
            {isPending ? <span aria-hidden="true"> (updating)</span> : null}
          </span>
          <Price
            variant="compact"
            amount={Number.parseFloat(cart.cost.totalAmount.amount)}
            formatted={formatPrice(cart.cost.totalAmount)}
            className="text-base"
          />
        </div>
        <p className="text-on-surface-secondary text-xs">
          Taxes and shipping calculated at checkout
        </p>
        {cart.checkoutUrl ? (
          <>
            <ShopPayButton width="100%" borderRadius="8px" />
            <ButtonAnchor href="/email-automation/checkout" variant="primary" size="md" block>
              Checkout
            </ButtonAnchor>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function CartDrawer({
  freeShippingThreshold,
}: {
  freeShippingThreshold?: Money | null;
}) {
  const totalQuantity = useCart((state) => state.data.totalQuantity);
  const cart = useCart((state) => state.data);
  const statusMessage = useCartStatusMessage();

  useEffect(() => {
    configureOpenCartAction();
    const dialog = document.getElementById(CART_DRAWER_ID);
    if (!(dialog instanceof HTMLDialogElement)) return;
    const handleToggle = () => {
      if (dialog.open) publishCartViewed(cart);
    };
    dialog.addEventListener("toggle", handleToggle);
    return () => dialog.removeEventListener("toggle", handleToggle);
  }, [cart]);

  return (
    <>
      <span
        role="status"
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-cart-status
      >
        {statusMessage}
      </span>
      <dialog
        id={CART_DRAWER_ID}
        className="drawer-right bg-surface text-on-surface"
        aria-labelledby="cart-drawer-title"
        data-testid="cart-drawer"
        closedby="any"
      >
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center py-2 ps-4">
            <div className="flex flex-1 items-center gap-2">
              <h2 id="cart-drawer-title" tabIndex={-1} className="text-on-surface text-lg font-medium">
                Cart
              </h2>
              <Badge variant="soft" tone="neutral" size="sm">
                {totalQuantity}
              </Badge>
            </div>
            <IconButton
              label="Close"
              variant="quiet"
              size="md"
              commandfor={CART_DRAWER_ID}
              command="close"
              onClick={() => closeCartDrawer()}
            >
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </div>
          <CartErrorBanner />
          <div className="flex-1 overflow-y-auto p-4">
            <CartLines />
          </div>
          <CartFooter freeShippingThreshold={freeShippingThreshold} />
        </div>
      </dialog>
    </>
  );
}
