import { CartSummary, EmptyState, Price, Skeleton } from "@agency/components";
import { ShopPayButton } from "@shopify/hydrogen/react";
import { useEffect } from "react";

import { publishCartViewed } from "~/components/AnalyticsTrackers";
import { CartLineItem } from "~/components/CartDrawer";
import { ButtonAnchor, PageContainer } from "~/components/ui";
import { useCart } from "~/lib/cart";
import { formatPrice } from "~/lib/money";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/cart";

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: formatPageTitle("Cart", getShopNameFromRootMatch(matches[0])) }];
}

export default function CartRoute() {
  const cart = useCart((state) => state.data);
  const loading = useCart((state) => state.loading);
  const lines = cart.lines.nodes;

  useEffect(() => {
    publishCartViewed(cart);
  }, [cart]);

  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <PageContainer className="py-12">
        <h1 id="cart-page-title" tabIndex={-1} className="type-display text-on-surface mb-8">
          Cart
        </h1>
        {loading ? (
          <div className="grid gap-4" aria-busy="true">
            <span role="status" className="sr-only">
              Loading cart
            </span>
            <Skeleton variant="row" />
            <Skeleton variant="row" />
          </div>
        ) : null}
        {!loading && lines.length === 0 ? (
          <EmptyState
            variant="panel"
            title="Your cart is empty"
            description="Looks like you haven't added anything to your cart yet."
          />
        ) : null}
        {lines.length > 0 ? (
          <div className="grid gap-8 lg:grid-cols-[2fr_1fr] lg:items-start">
            <ul role="list" className="divide-border divide-y">
              {lines.map((line) => (
                <CartLineItem key={line.id} line={line} emptyCartFocusId="cart-page-title" />
              ))}
            </ul>
            <CartSummary
              variant="panel"
              heading="Cart summary"
              headingAs="h2"
              lines={
                <span className="sr-only">
                  {lines.length} {lines.length === 1 ? "item" : "items"} in your cart.
                </span>
              }
              total={
                <Price
                  variant="compact"
                  amount={Number.parseFloat(cart.cost.totalAmount.amount)}
                  formatted={formatPrice(cart.cost.totalAmount)}
                  className="text-base"
                />
              }
              totalLabel="Estimated total"
              shipping={null}
              tax={null}
              note="Taxes and shipping calculated at checkout"
              checkoutAction={
                cart.checkoutUrl ? (
                  <div className="grid gap-3">
                    <ShopPayButton width="100%" borderRadius="8px" />
                    <ButtonAnchor href={cart.checkoutUrl} variant="primary" size="md" block>
                      Checkout
                    </ButtonAnchor>
                  </div>
                ) : undefined
              }
            />
          </div>
        ) : null}
      </PageContainer>
    </main>
  );
}
