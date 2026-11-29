import { redirect } from "react-router";
import { cartReaderContext } from "~/lib/cart-handlers";
import { customerAccountContext } from "~/lib/customer-account";
import { envContext } from "~/lib/env";
import { recordAuthenticatedCartEvent } from "~/lib/email-automation";
import type { Route } from "./+types/email-checkout";

/** Checkout still works for guests; their activity never enters email automation. */
export async function loader({ context, request }: Route.LoaderArgs) {
  const result = await context.get(cartReaderContext)();
  const cart = result.data.cart;
  if (!cart?.checkoutUrl || result.data.errors?.length || !cart.totalQuantity) return redirect("/cart");
  context.waitUntil(recordAuthenticatedCartEvent(context.get(envContext), request, context.get(customerAccountContext), cart, "checkout.started").catch(() => console.error("Email checkout event was not recorded")));
  return redirect(cart.checkoutUrl, { headers: { "Cache-Control": "private, no-store" } });
}
