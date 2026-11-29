/**
 * One-time Email Marketing hooks for shared routes (discovered by app/lib/optional-plugin-hooks.server.ts).
 * Engine routes verify the request (storefront signature or Shopify webhook HMAC) and then hand the trusted
 * input to these hooks; a premium client has no email-marketing folder, so native enrollment simply does not run.
 */
import type { AuthenticatedEmailAutomationEvent } from "../email-engine/email-automation-event-contract";
import type { ShopifyWebhookContext } from "../email-engine/email-commerce-webhook-context";
import { getEmailRuntimeSettings } from "../email-engine/email-runtime-settings.server";
import {
  handleEmailWebhookOnce,
  handleShopifyCustomerWebhook,
  handleShopifyFulfillmentCreatedWebhook,
  handleShopifyOrderCreatedWebhook,
} from "./email-commerce-event-adapters.server";
import { handleShopifyInventoryLevelWebhook } from "./email-product-interest.server";
import { enrollCustomerInMatchingEmailSequences } from "./email-sequence-enrollment-and-delivery.server";

/** Verified storefront event → native sequences. Returns the number of jobs queued. */
export async function enrollNativeEmailAutomationEvent(
  shop: string,
  event: AuthenticatedEmailAutomationEvent,
): Promise<number> {
  return enrollCustomerInMatchingEmailSequences(event, shop);
}

/** "ORDERS_CREATE" and "orders/create" both normalize to "orders_create". */
const normalizedTopic = (topic: string) => topic.toLowerCase().replace(/\//g, "_");

const NATIVE_EMAIL_WEBHOOK_HANDLERS: Record<
  string,
  (ctx: ShopifyWebhookContext) => Promise<unknown>
> = {
  orders_create: (ctx) => handleShopifyOrderCreatedWebhook(ctx),
  customers_create: (ctx) => handleShopifyCustomerWebhook(ctx),
  customers_update: (ctx) => handleShopifyCustomerWebhook(ctx),
  fulfillments_create: (ctx) => handleShopifyFulfillmentCreatedWebhook(ctx),
  inventory_levels_update: async (ctx) =>
    handleShopifyInventoryLevelWebhook(ctx, (await getEmailRuntimeSettings(ctx.shop)).storeUrl),
};

/**
 * HMAC-verified commerce webhook → native email events, processed once per webhook id. Errors propagate so the
 * route answers 5xx and Shopify retries (no receipt is stored for a failed attempt).
 */
export async function handleNativeEmailCommerceWebhook(context: ShopifyWebhookContext): Promise<void> {
  const handler = NATIVE_EMAIL_WEBHOOK_HANDLERS[normalizedTopic(context.topic)];
  if (!handler) return;
  await handleEmailWebhookOnce(context, handler);
}

/** /app/agent-packages: native email drafts. */
export { emailAgentPackageKind as agentPackageKind } from "./email-agent-package-kind.server";
