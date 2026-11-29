import type { ActionFunctionArgs } from "react-router";
import { isAuthenticatedEmailAutomationEvent } from "../features/email-engine/email-automation-event-contract";
import { enrollInstalledNativeEmailAutomation } from "../features/email-engine/native-email-plugin-hooks.server";
import { readSignedEmailStorefrontRequest } from "../features/email-engine/email-storefront-signed-request.server";
import { runOptionalPluginLifecycleHook } from "../lib/optional-plugin-hooks.server";

export async function action({ request }: ActionFunctionArgs) {
  const signed = await readSignedEmailStorefrontRequest(request);
  if (!signed.ok) return signed.response;
  const { shop, payload } = signed;
  if (!isAuthenticatedEmailAutomationEvent(payload, shop))
    return new Response(null, { status: 400 });
  // Optional add-ons (e.g. Email Premium) observe the verified event; absent add-ons contribute nothing.
  await runOptionalPluginLifecycleHook("capturePremiumVerifiedAutomationEvent", shop, payload);
  // Native one-time sequences (Email Marketing); 0 when that plugin is not installed.
  return Response.json({
    queued: await enrollInstalledNativeEmailAutomation(shop, payload),
  });
}
