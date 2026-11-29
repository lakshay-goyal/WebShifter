/** Forward Shopify products/update webhooks to the Pinterest agent as product events. */
import {
  PinterestAgentApiClient,
  PinterestConnectionFactory,
} from "./pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "./pinterest-workspace-repository.server";
import type { PinterestProfile } from "./pinterest-plugin-contracts";

/**
 * Only the launch agent's protocol accepts product events. Data, not a tier import: on a premium client no
 * launch connection or launch settings exist, so forwarding resolves to `not_configured`.
 */
const PRODUCT_EVENT_PROFILE: PinterestProfile = "launch";

export type PinterestProductEvent = {
  event_id: string;
  type:
    | "product.updated"
    | "product.out_of_stock"
    | "product.price_changed"
    | "product.deleted";
  product_ids: string[];
  occurred_at?: string;
  source: string;
};

/** Map a REST-format products/update payload onto the agent's canonical variant IDs. */
export function buildPinterestProductEvent(
  webhookId: string,
  payload: any,
): PinterestProductEvent | null {
  const variants: any[] = Array.isArray(payload?.variants) ? payload.variants : [];
  const productIds = variants
    .map((variant) => String(variant?.id ?? ""))
    .filter((id) => /^[0-9]{1,30}$/.test(id))
    .slice(0, 250)
    .map((id) => `shopify_${id}`);
  if (!productIds.length) return null;
  const tracked = (variant: any) =>
    variant?.inventory_management === "shopify" &&
    variant?.inventory_policy !== "continue";
  const soldOut =
    variants.length > 0 &&
    variants.every(
      (variant) =>
        tracked(variant) && Number(variant?.inventory_quantity ?? 0) <= 0,
    );
  const type =
    payload?.status && payload.status !== "active"
      ? "product.deleted"
      : soldOut
        ? "product.out_of_stock"
        : "product.updated";
  const eventId = `shopify:${String(webhookId || "").replace(/[^A-Za-z0-9_.:-]/g, "")}`.slice(
    0,
    120,
  );
  if (eventId.length < 16) return null;
  const updatedAt = Date.parse(String(payload?.updated_at || ""));
  return {
    event_id: eventId,
    type,
    product_ids: productIds,
    ...(Number.isFinite(updatedAt)
      ? { occurred_at: new Date(updatedAt).toISOString() }
      : {}),
    source: "shopify_products_update",
  };
}

export async function forwardPinterestProductWebhook(
  shop: string,
  webhookId: string,
  payload: unknown,
  dependencies: {
    connections?: PinterestConnectionFactory;
    workspace?: (shop: string) => Pick<PinterestWorkspaceRepository, "settings">;
    transport?: typeof fetch;
  } = {},
) {
  try {
    const factory = dependencies.connections || new PinterestConnectionFactory();
    const connection =
      typeof factory.resolveForShop === "function"
        ? await factory.resolveForShop(shop, PRODUCT_EVENT_PROFILE)
        : factory.resolve(shop, PRODUCT_EVENT_PROFILE);
    if (!connection) return { forwarded: false, reason: "not_configured" };
    const workspace = (
      dependencies.workspace || ((value) => new PinterestWorkspaceRepository(value))
    )(shop);
    if (!(await workspace.settings(PRODUCT_EVENT_PROFILE)).enabled)
      return { forwarded: false, reason: "disabled" };
    const event = buildPinterestProductEvent(webhookId, payload);
    if (!event) return { forwarded: false, reason: "no_variants" };
    await new PinterestAgentApiClient(
      connection,
      dependencies.transport,
    ).productEvent(event);
    return { forwarded: true, event_id: event.event_id, type: event.type };
  } catch {
    // Never fail the webhook: the agent re-validates current facts before any publication.
    return { forwarded: false, reason: "unavailable" };
  }
}
