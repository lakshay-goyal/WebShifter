/** Shopify inventory_levels/update webhook → back-in-stock notifications for open notify-me subscriptions. */
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleEmailWebhookOnce } from "../features/email-marketing/email-commerce-event-adapters.server";
import { handleShopifyInventoryLevelWebhook } from "../features/email-marketing/email-product-interest.server";
import { getEmailRuntimeSettings } from "../features/email-marketing/email-runtime-settings.server";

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
    async (ctx) =>
      handleShopifyInventoryLevelWebhook(
        ctx,
        (await getEmailRuntimeSettings(ctx.shop)).storeUrl,
      ),
  );
  return new Response(null, { status: 200 });
};
