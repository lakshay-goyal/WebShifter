/**
 * Engine entry points for the optional one-time Email Marketing plugin. Unlike lifecycle hooks, errors propagate:
 * a failed native enrollment must still answer 5xx so the storefront or Shopify retries, as before the split.
 * With no plugin installed (premium client) both are no-ops.
 */
import { listOptionalPluginHooks } from "../../lib/optional-plugin-hooks.server";
import type { AuthenticatedEmailAutomationEvent } from "./email-automation-event-contract";
import type { ShopifyWebhookContext } from "./email-commerce-webhook-context";

/** Sum of jobs queued by every installed native email plugin; 0 when none is installed. */
export async function enrollInstalledNativeEmailAutomation(
  shop: string,
  event: AuthenticatedEmailAutomationEvent,
): Promise<number> {
  let queued = 0;
  for (const enroll of await listOptionalPluginHooks("enrollNativeEmailAutomationEvent"))
    queued += (await enroll(shop, event)) || 0;
  return queued;
}

/** Hand an HMAC-verified commerce webhook to every installed native email plugin. */
export async function handleInstalledNativeEmailCommerceWebhook(context: ShopifyWebhookContext): Promise<void> {
  for (const handle of await listOptionalPluginHooks("handleNativeEmailCommerceWebhook")) await handle(context);
}
