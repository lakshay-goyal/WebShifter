/** Shopify fulfillments/create webhook → email automation events (HMAC-verified by authenticate.webhook, processed once per webhook id). */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  handleEmailWebhookOnce,
  handleShopifyFulfillmentCreatedWebhook,
} from "../features/email-marketing/email-commerce-event-adapters.server";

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
    (ctx) => handleShopifyFulfillmentCreatedWebhook(ctx),
  );
  return new Response(null, { status: 200 });
};
