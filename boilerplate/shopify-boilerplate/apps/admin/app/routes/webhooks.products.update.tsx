import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { forwardPinterestProductWebhook } from "../features/pinterest-engine/pinterest-product-event-forwarder.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, webhookId, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} Event for ${shop}`);
  // Pinterest: mark stale drafts / queue live-Pin follow-ups (no-op unless enabled).
  await forwardPinterestProductWebhook(shop, webhookId, payload);

  return new Response(null, { status: 200 });
};
