/** Shopify orders/create webhook → native email events (optional one-time plugin, once per webhook id) + agent attribution. HMAC-verified by authenticate.webhook. */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleInstalledNativeEmailCommerceWebhook } from "../features/email-engine/native-email-plugin-hooks.server";
import { attributeShopifyOrderToAgents } from "../features/agent-telemetry/agent-telemetry.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const context = await authenticate.webhook(request);
  await handleInstalledNativeEmailCommerceWebhook({
    shop: context.shop,
    topic: context.topic,
    webhookId: context.webhookId,
    payload: context.payload,
    admin: context.admin,
  });
  // Last-touch attribution (amid link or a click/chat within 7 days); one order_attributed per order, never throws.
  await attributeShopifyOrderToAgents(context.shop, context.payload as never);
  return new Response(null, { status: 200 });
};
