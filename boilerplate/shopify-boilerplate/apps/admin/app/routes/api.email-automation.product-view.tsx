/** Storefront server → product view beacon for an identified customer (browse abandonment). */
import type { ActionFunctionArgs } from "react-router";
import { enrollVerifiedEmailEvent } from "../features/email-marketing/email-sequence-enrollment-and-delivery.server";
import { mapProductViewToEmailEvent } from "../features/email-marketing/email-product-interest.server";
import { readSignedEmailStorefrontRequest } from "../features/email-marketing/email-storefront-signed-request.server";

export async function action({ request }: ActionFunctionArgs) {
  const signed = await readSignedEmailStorefrontRequest(request, 8192);
  if (!signed.ok) return signed.response;
  const event = mapProductViewToEmailEvent(signed.payload, signed.shop);
  if (!event) return new Response(null, { status: 400 });
  return Response.json({ queued: await enrollVerifiedEmailEvent(event) });
}
