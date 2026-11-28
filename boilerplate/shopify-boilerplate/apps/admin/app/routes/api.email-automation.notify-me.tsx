/** Storefront server → back-in-stock subscription for the signed-in customer (signed bridge request). */
import type { ActionFunctionArgs } from "react-router";
import {
  isBackInStockSubscriptionRequest,
  subscribeCustomerToBackInStock,
} from "../features/email-marketing/email-product-interest.server";
import { readSignedEmailStorefrontRequest } from "../features/email-marketing/email-storefront-signed-request.server";

export async function action({ request }: ActionFunctionArgs) {
  const signed = await readSignedEmailStorefrontRequest(request, 4096);
  if (!signed.ok) return signed.response;
  if (!isBackInStockSubscriptionRequest(signed.payload, signed.shop))
    return new Response(null, { status: 400 });
  await subscribeCustomerToBackInStock(signed.payload);
  return Response.json({ subscribed: true });
}
