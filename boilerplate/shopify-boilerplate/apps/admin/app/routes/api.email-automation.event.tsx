import type { ActionFunctionArgs } from "react-router";
import {
  enrollCustomerInMatchingEmailSequences,
  isAuthenticatedEmailAutomationEvent,
} from "../features/email-marketing/email-sequence-enrollment-and-delivery.server";
import { readSignedEmailStorefrontRequest } from "../features/email-marketing/email-storefront-signed-request.server";
import { runOptionalPluginLifecycleHook } from "../lib/optional-plugin-hooks.server";

export async function action({ request }: ActionFunctionArgs) {
  const signed = await readSignedEmailStorefrontRequest(request);
  if (!signed.ok) return signed.response;
  const { shop, payload } = signed;
  if (!isAuthenticatedEmailAutomationEvent(payload, shop))
    return new Response(null, { status: 400 });
  // Optional add-ons (e.g. Email Premium) observe the verified event; absent add-ons contribute nothing.
  await runOptionalPluginLifecycleHook("capturePremiumVerifiedAutomationEvent", shop, payload);
  return Response.json({
    queued: await enrollCustomerInMatchingEmailSequences(payload, shop),
  });
}
