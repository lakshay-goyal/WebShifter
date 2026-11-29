/** Shopify customers/update webhook → native email events via the optional one-time plugin (HMAC-verified by authenticate.webhook, processed once per webhook id). */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleInstalledNativeEmailCommerceWebhook } from "../features/email-engine/native-email-plugin-hooks.server";
import { recordEmailUnsubscribeTelemetry } from "../features/agent-telemetry/agent-telemetry-instrumentation.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const context = await authenticate.webhook(request);
  await handleInstalledNativeEmailCommerceWebhook({
    shop: context.shop,
    topic: context.topic,
    webhookId: context.webhookId,
    payload: context.payload,
    admin: context.admin,
  });
  // Unsubscribe telemetry is tier-neutral (consent state comes from Shopify), so it runs with or without native email.
  await recordEmailUnsubscribeTelemetry(context.shop, context.webhookId, context.payload);
  return new Response(null, { status: 200 });
};
