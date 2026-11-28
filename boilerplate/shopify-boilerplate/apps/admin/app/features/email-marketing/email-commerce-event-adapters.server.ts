/** Map verified Shopify webhooks to email runtime events and supply the profile's built-in values. */
import db from "../../db.server";
import {
  enrollVerifiedEmailEvent,
  type AuthenticatedEmailAutomationEvent,
  type EmailEventLineItem,
} from "./email-sequence-enrollment-and-delivery.server";
import {
  loadStoredEmailRuntimeSettings,
  resolveEmailRuntimeSettings,
} from "./email-runtime-settings.server";

type AdminGraphql = (
  query: string,
  options?: { variables?: Record<string, unknown> },
) => Promise<Response>;
export type ShopifyWebhookContext = {
  shop: string;
  topic: string;
  webhookId: string;
  payload: unknown;
  admin?: { graphql: AdminGraphql };
};
const customerGid = (id: unknown) =>
  typeof id === "number" || (typeof id === "string" && /^\d+$/.test(id))
    ? `gid://shopify/Customer/${id}`
    : typeof id === "string" && /^gid:\/\/shopify\/Customer\/\d+$/.test(id)
      ? id
      : "";
const numericId = (gid: string) => gid.split("/").pop() || "";
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const https = (v: unknown) => (/^https:\/\//i.test(str(v)) ? str(v) : "");

/** Process each webhook once. Enrollment is idempotent too, so a lost receipt only costs a no-op replay. */
export async function handleEmailWebhookOnce(
  ctx: ShopifyWebhookContext,
  handler: (ctx: ShopifyWebhookContext) => Promise<unknown>,
  database: typeof db = db,
) {
  if (!ctx.webhookId) return handler(ctx);
  const seen = await database.emailAutomationWebhookReceipt.findUnique({
    where: { shop_webhookId: { shop: ctx.shop, webhookId: ctx.webhookId } },
  });
  if (seen) return 0;
  const result = await handler(ctx);
  await database.emailAutomationWebhookReceipt
    .create({ data: { shop: ctx.shop, webhookId: ctx.webhookId, topic: ctx.topic } })
    .catch((error: { code?: string }) => {
      if (error.code !== "P2002") throw error;
    });
  return result;
}

export type ShopifyOrderLineItemDetails = {
  title: string;
  variantTitle?: string | null;
  quantity: number;
  price: string;
  imageUrl?: string | null;
  productUrl?: string | null;
  productId?: string | null;
};
export const READ_EMAIL_ORDER_LINE_ITEMS_QUERY = `#graphql
query EmailOrderLineItems($id: ID!) {
  order(id: $id) {
    lineItems(first: 50) { nodes {
      title variantTitle quantity
      originalUnitPriceSet { shopMoney { amount } }
      image { url }
      product { id handle onlineStoreUrl }
    } }
  }
}`;
async function readGraphql<T>(admin: ShopifyWebhookContext["admin"], query: string, variables: Record<string, unknown>) {
  if (!admin) return null;
  const response = await admin.graphql(query, { variables });
  const body = (await response.json()) as { data?: T; errors?: unknown[] };
  if (!response.ok || body.errors?.length) throw new Error("Admin API lookup failed");
  return body.data || null;
}
/** Order line items with storefront URLs and images (Admin API), or the webhook's own lines as fallback. */
export async function readEmailOrderLineItems(
  admin: ShopifyWebhookContext["admin"],
  orderGid: string,
  storeUrl: string,
): Promise<ShopifyOrderLineItemDetails[] | null> {
  const data = await readGraphql<{
    order?: { lineItems: { nodes: { title: string; variantTitle?: string | null; quantity: number; originalUnitPriceSet?: { shopMoney?: { amount: string } }; image?: { url: string } | null; product?: { id: string; handle: string; onlineStoreUrl?: string | null } | null }[] } };
  }>(admin, READ_EMAIL_ORDER_LINE_ITEMS_QUERY, { id: orderGid });
  if (!data?.order) return null;
  return data.order.lineItems.nodes.map((n) => ({
    title: n.title,
    variantTitle: n.variantTitle,
    quantity: n.quantity,
    price: n.originalUnitPriceSet?.shopMoney?.amount || "0",
    imageUrl: n.image?.url || "",
    productId: n.product?.id ? numericId(n.product.id) : "",
    productUrl:
      n.product?.onlineStoreUrl ||
      (n.product?.handle && https(storeUrl)
        ? `${storeUrl.replace(/\/$/, "")}/products/${n.product.handle}`
        : ""),
  }));
}
export function toEmailLineItems(
  lines: ShopifyOrderLineItemDetails[],
  fallbackUrl: string,
): EmailEventLineItem[] {
  return lines.slice(0, 50).map((l) => ({
    title: str(l.title).slice(0, 500),
    variant_title: str(l.variantTitle).slice(0, 500),
    quantity: str(l.quantity),
    price: str(l.price),
    image_url: https(l.imageUrl),
    url: https(l.productUrl) || fallbackUrl,
  }));
}
type OrderPayload = {
  id?: number | string;
  admin_graphql_api_id?: string;
  name?: string;
  order_number?: number;
  order_status_url?: string;
  total_price?: string;
  currency?: string;
  presentment_currency?: string;
  created_at?: string;
  customer?: { id?: number | string; admin_graphql_api_id?: string } | null;
  line_items?: { title?: string; variant_title?: string | null; quantity?: number; price?: string; product_id?: number | null }[];
};
/** orders/create → order.placed with order built-ins and line_items. Guests without a customer record are skipped. */
export function mapShopifyOrderToEmailEvent(
  shop: string,
  payload: OrderPayload,
  lines: ShopifyOrderLineItemDetails[] | null,
  now = Date.now(),
): AuthenticatedEmailAutomationEvent | null {
  const customerId = customerGid(payload.customer?.admin_graphql_api_id || payload.customer?.id);
  const id = str(payload.id);
  if (!customerId || !/^\d+$/.test(id)) return null;
  const statusUrl = https(payload.order_status_url);
  const resolved =
    lines ||
    (payload.line_items || []).map((l) => ({
      title: str(l.title),
      variantTitle: l.variant_title,
      quantity: Number(l.quantity || 0),
      price: str(l.price || "0"),
      productId: l.product_id ? String(l.product_id) : "",
    }));
  const created = Date.parse(str(payload.created_at));
  return {
    shop,
    customerId,
    event: "order.placed",
    subject: `order:${id}`,
    timestamp: Number.isNaN(created) ? now : Math.min(created, now),
    values: {
      "order.id": id,
      "order.number": str(payload.name || payload.order_number),
      "order.status_url": statusUrl,
      "order.total_price": str(payload.total_price),
      "order.currency": str(payload.currency || payload.presentment_currency),
      "order.created_at": str(payload.created_at),
      "order.line_items": toEmailLineItems(resolved, statusUrl),
      "order.product_ids": [...new Set(resolved.map((l) => str(l.productId)).filter(Boolean))].join(",").slice(0, 2000),
    },
  };
}
export async function handleShopifyOrderCreatedWebhook(ctx: ShopifyWebhookContext) {
  const payload = ctx.payload as OrderPayload;
  const orderGid = payload.admin_graphql_api_id || `gid://shopify/Order/${str(payload.id)}`;
  const installed = await db.emailAutomationPackage.findUnique({ where: { shop: ctx.shop } });
  const settings = resolveEmailRuntimeSettings(
    installed ? JSON.parse(installed.payload).delivery : undefined,
    process.env,
    await loadStoredEmailRuntimeSettings(ctx.shop),
  );
  let lines: ShopifyOrderLineItemDetails[] | null = null;
  try {
    lines = await readEmailOrderLineItems(ctx.admin, orderGid, settings.storeUrl);
  } catch {
    lines = null; // Webhook lines still enroll; URLs fall back to the order status page.
  }
  const event = mapShopifyOrderToEmailEvent(ctx.shop, payload, lines);
  return event ? enrollVerifiedEmailEvent(event) : 0;
}

type CustomerPayload = {
  id?: number | string;
  admin_graphql_api_id?: string;
  email_marketing_consent?: { state?: string } | null;
  created_at?: string;
};
export function mapShopifyCustomerToEmailEvents(
  shop: string,
  topic: "customers/create" | "customers/update",
  payload: CustomerPayload,
  now = Date.now(),
): AuthenticatedEmailAutomationEvent[] {
  const customerId = customerGid(payload.admin_graphql_api_id || payload.id);
  if (!customerId) return [];
  const subject = `customer:${numericId(customerId)}`;
  const base = { shop, customerId, subject, timestamp: now, values: {} };
  const events: AuthenticatedEmailAutomationEvent[] = [];
  if (topic === "customers/create") events.push({ ...base, event: "customer.created" });
  if (payload.email_marketing_consent?.state?.toLowerCase() === "subscribed")
    events.push({ ...base, event: "customer.subscribed" });
  return events;
}
/** customers/create and customers/update: enroll created/subscribed; an unsubscribe cancels pending commercial work. */
export async function handleShopifyCustomerWebhook(ctx: ShopifyWebhookContext, database: typeof db = db) {
  const payload = ctx.payload as CustomerPayload;
  const topic = ctx.topic.toLowerCase().replace("_", "/") as "customers/create" | "customers/update";
  const state = payload.email_marketing_consent?.state?.toLowerCase();
  const customerId = customerGid(payload.admin_graphql_api_id || payload.id);
  if (customerId && state && state !== "subscribed" && state !== "pending")
    await database.emailAutomationJob.updateMany({
      where: { shop: ctx.shop, customerId, commercial: true, status: { in: ["pending", "paused"] } },
      data: { status: "cancelled", error: "Marketing consent withdrawn" },
    });
  let count = 0;
  for (const event of mapShopifyCustomerToEmailEvents(ctx.shop, topic, payload))
    count += await enrollVerifiedEmailEvent(event, database);
  return count;
}

type FulfillmentPayload = {
  id?: number | string;
  order_id?: number | string;
  tracking_company?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  tracking_urls?: string[];
  created_at?: string;
};
export const READ_EMAIL_FULFILLMENT_ORDER_QUERY = `#graphql
query EmailFulfillmentOrder($id: ID!) {
  order(id: $id) { name statusPageUrl customer { id } }
}`;
export function mapShopifyFulfillmentToEmailEvent(
  shop: string,
  payload: FulfillmentPayload,
  order: { name?: string; statusPageUrl?: string; customer?: { id: string } | null } | null,
  now = Date.now(),
): AuthenticatedEmailAutomationEvent | null {
  const customerId = customerGid(order?.customer?.id);
  const id = str(payload.id);
  if (!customerId || !/^\d+$/.test(id)) return null;
  return {
    shop,
    customerId,
    event: "fulfillment.shipped",
    subject: `fulfillment:${id}`,
    timestamp: now,
    values: {
      "fulfillment.id": id,
      "fulfillment.order_id": str(payload.order_id),
      "fulfillment.order_number": str(order?.name),
      "fulfillment.status_url": https(order?.statusPageUrl),
      "fulfillment.tracking_company": str(payload.tracking_company).slice(0, 200),
      "fulfillment.tracking_number": str(payload.tracking_number).slice(0, 200),
      "fulfillment.tracking_url": https(payload.tracking_url || payload.tracking_urls?.[0]),
    },
  };
}
export async function handleShopifyFulfillmentCreatedWebhook(ctx: ShopifyWebhookContext) {
  const payload = ctx.payload as FulfillmentPayload;
  const data = await readGraphql<{ order?: { name: string; statusPageUrl: string; customer?: { id: string } | null } }>(
    ctx.admin,
    READ_EMAIL_FULFILLMENT_ORDER_QUERY,
    { id: `gid://shopify/Order/${str(payload.order_id)}` },
  );
  const event = mapShopifyFulfillmentToEmailEvent(ctx.shop, payload, data?.order || null);
  return event ? enrollVerifiedEmailEvent(event) : 0;
}
