/** Shopify fulfillments/create webhook → native email events via the optional one-time plugin (HMAC-verified by authenticate.webhook, processed once per webhook id). */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleInstalledNativeEmailCommerceWebhook } from "../features/email-engine/native-email-plugin-hooks.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const context = await authenticate.webhook(request);
  await handleInstalledNativeEmailCommerceWebhook({
    shop: context.shop,
    topic: context.topic,
    webhookId: context.webhookId,
    payload: context.payload,
    admin: context.admin,
  });
  return new Response(null, { status: 200 });
};
