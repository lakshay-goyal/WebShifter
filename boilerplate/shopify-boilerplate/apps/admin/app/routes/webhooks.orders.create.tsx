/** Shopify orders/create webhook → email automation events (HMAC-verified by authenticate.webhook, processed once per webhook id). */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  handleEmailWebhookOnce,
  handleShopifyOrderCreatedWebhook,
} from "../features/email-marketing/email-commerce-event-adapters.server";
import { attributeShopifyOrderToAgents } from "../features/agent-telemetry/agent-telemetry.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const context = await authenticate.webhook(request);
  await handleEmailWebhookOnce(
    {
      shop: context.shop,
      topic: context.topic,
      webhookId: context.webhookId,
      payload: context.payload,
      admin: context.admin,
    },
    (ctx) => handleShopifyOrderCreatedWebhook(ctx),
  );
  // Last-touch attribution (amid link or a click/chat within 7 days); one order_attributed per order, never throws.
  await attributeShopifyOrderToAgents(context.shop, context.payload as never);
  return new Response(null, { status: 200 });
};
