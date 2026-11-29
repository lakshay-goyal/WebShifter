import { CartSummary, Skeleton } from "@agency/components";
import { useEffect } from "react";
import { useRouteLoaderData } from "react-router";

import { publishCartViewed } from "~/components/AnalyticsTrackers";
import { CartCheckoutAction, CartTotalPrice } from "~/components/CartCheckoutAction";
import { CartLineItem } from "~/components/CartDrawer";
import { FreeShippingProgress } from "~/components/sections/free-shipping-progress";
import { EmptyScene } from "~/signature/EmptyScene";
import { ArcEdge } from "~/signature/motifs";
import { useCart } from "~/lib/cart";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { loader as rootLoader } from "~/root";

import type { Route } from "./+types/cart";

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: formatPageTitle("Cart", getShopNameFromRootMatch(matches[0])) }];
}

export default function CartRoute() {
  const cart = useCart((state) => state.data);
  const loading = useCart((state) => state.loading);
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const freeShippingThreshold = rootData?.freeShippingThreshold ?? null;
  const lines = cart.lines.nodes;

  useEffect(() => {
    publishCartViewed(cart);
  }, [cart]);

  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <header className="ca-cart-band">
        <div className="ca-wrap">
          <h1 id="cart-page-title" tabIndex={-1} className="ca-display ca-display--section">
            Cart
          </h1>
          {lines.length > 0 ? (
            <p className="ca-cart-count-line">
              <span className="ca-code">
                {cart.totalQuantity} {cart.totalQuantity === 1 ? "chair" : "chairs"}
              </span>
            </p>
          ) : null}
        </div>
      </header>
      <div className="ca-wrap ca-cart-body">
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
          <EmptyScene
            title="Your cart is empty"
            description="No chairs on the plinth yet. Start from a range:"
            links={rootData?.navigation ?? []}
          />
        ) : null}
        {lines.length > 0 ? (
          <div className="ca-cart-grid">
            <ul role="list" className="ca-cart-lines @container">
              {lines.map((line) => (
                <CartLineItem key={line.id} line={line} emptyCartFocusId="cart-page-title" />
              ))}
            </ul>
            <CartSummary
              className="ca-cart-summary"
              variant="panel"
              heading="Cart summary"
              headingAs="h2"
              lines={
                <span className="sr-only">
                  {lines.length} {lines.length === 1 ? "item" : "items"} in your cart.
                </span>
              }
              total={<CartTotalPrice className="text-base" />}
              totalLabel="Estimated total"
              shipping={null}
              tax={null}
              note={
                freeShippingThreshold && cart.cost.subtotalAmount ? (
                  <FreeShippingProgress
                    subtotal={cart.cost.subtotalAmount}
                    threshold={freeShippingThreshold}
                  />
                ) : undefined
              }
              checkoutAction={<CartCheckoutAction />}
            />
          </div>
        ) : null}
      </div>
      <div className="ca-cart-tail" aria-hidden="true">
        <ArcEdge />
      </div>
    </main>
  );
}
