/** Back-in-stock subscriptions, browse-abandonment views and the inventory 0 → >0 fan-out. */
import { randomUUID } from "node:crypto";
import db from "../../db.server";
import {
  enrollVerifiedEmailEvent,
  type AuthenticatedEmailAutomationEvent,
} from "./email-sequence-enrollment-and-delivery.server";
import type { ShopifyWebhookContext } from "./email-commerce-event-adapters.server";

const PRODUCT_GID = /^gid:\/\/shopify\/Product\/\d+$/;
const VARIANT_GID = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
const CUSTOMER_GID = /^gid:\/\/shopify\/Customer\/\d+$/;
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const https = (v: unknown) => (/^https:\/\//i.test(str(v)) ? str(v) : "");

export type BackInStockSubscriptionRequest = {
  shop: string;
  customerId: string;
  productId: string;
  variantId: string;
  timestamp: number;
};
export function isBackInStockSubscriptionRequest(
  input: unknown,
  shop: string,
  now = Date.now(),
): input is BackInStockSubscriptionRequest {
  const p = input as BackInStockSubscriptionRequest;
  return (
    !!p &&
    typeof p === "object" &&
    p.shop === shop &&
    CUSTOMER_GID.test(p.customerId) &&
    PRODUCT_GID.test(p.productId) &&
    VARIANT_GID.test(p.variantId) &&
    Number.isSafeInteger(p.timestamp) &&
    Math.abs(now - p.timestamp) <= 300_000
  );
}
/** Identified customer asks to be told when a variant is back. A re-subscription after a notice starts a new subject. */
export async function subscribeCustomerToBackInStock(
  request: BackInStockSubscriptionRequest,
  database: typeof db = db,
) {
  const where = {
    shop_customerId_variantId: {
      shop: request.shop,
      customerId: request.customerId,
      variantId: request.variantId,
    },
  };
  const existing = await database.emailAutomationBackInStockSubscription.findUnique({ where });
  if (existing && !existing.notifiedAt) return existing.id;
  if (existing) await database.emailAutomationBackInStockSubscription.delete({ where });
  const created = await database.emailAutomationBackInStockSubscription.create({
    data: {
      id: randomUUID(),
      shop: request.shop,
      customerId: request.customerId,
      productId: request.productId,
      variantId: request.variantId,
    },
  });
  return created.id;
}

export type ProductViewRequest = {
  shop: string;
  customerId: string;
  timestamp: number;
  product: { id: string; title: string; url: string; imageUrl?: string; price?: string; currency: string };
};
/** Signed view beacon → product.viewed (browse abandonment derived after the inactivity interval). */
export function mapProductViewToEmailEvent(
  input: unknown,
  shop: string,
  now = Date.now(),
): AuthenticatedEmailAutomationEvent | null {
  const p = input as ProductViewRequest;
  if (
    !p ||
    typeof p !== "object" ||
    p.shop !== shop ||
    !CUSTOMER_GID.test(p.customerId) ||
    !Number.isSafeInteger(p.timestamp) ||
    Math.abs(now - p.timestamp) > 300_000 ||
    !p.product ||
    !PRODUCT_GID.test(p.product.id) ||
    typeof p.product.title !== "string" ||
    !p.product.title ||
    !https(p.product.url) ||
    !/^[A-Z]{3}$/.test(str(p.product.currency))
  )
    return null;
  const productId = p.product.id.split("/").pop()!;
  const viewId = `${productId}-${p.timestamp}`;
  return {
    shop,
    customerId: p.customerId,
    event: "product.viewed",
    subject: `product:${p.customerId.split("/").pop()}:${viewId}`,
    timestamp: p.timestamp,
    values: {
      "product.id": viewId,
      "product.product_id": productId,
      "product.title": p.product.title.slice(0, 500),
      "product.url": https(p.product.url),
      "product.image_url": https(p.product.imageUrl),
      "product.price": /^-?\d{1,15}(\.\d+)?$/.test(str(p.product.price)) ? str(p.product.price) : "",
      "product.currency": str(p.product.currency),
    },
  };
}

export const READ_EMAIL_INVENTORY_ITEM_QUERY = `#graphql
query EmailInventoryItem($id: ID!) {
  shop { currencyCode }
  inventoryItem(id: $id) {
    variant { id title price product { id title handle onlineStoreUrl featuredImage { url } } }
  }
}`;
type InventoryVariant = {
  id: string;
  title?: string;
  price?: string;
  product: { id: string; title: string; handle?: string; onlineStoreUrl?: string | null; featuredImage?: { url: string } | null };
};
export function mapBackInStockSubscriptionToEmailEvent(
  subscription: { id: string; shop: string; customerId: string },
  variant: InventoryVariant,
  currency: string,
  storeUrl: string,
  now = Date.now(),
): AuthenticatedEmailAutomationEvent {
  const url =
    https(variant.product.onlineStoreUrl) ||
    (https(storeUrl) && variant.product.handle
      ? `${storeUrl.replace(/\/$/, "")}/products/${variant.product.handle}`
      : https(storeUrl));
  return {
    shop: subscription.shop,
    customerId: subscription.customerId,
    event: "inventory.back_in_stock",
    subject: `inventory:${subscription.id}`,
    timestamp: now,
    values: {
      "inventory.id": subscription.id,
      "inventory.product_title": variant.product.title.slice(0, 500),
      "inventory.variant_title": str(variant.title) === "Default Title" ? "" : str(variant.title).slice(0, 500),
      "inventory.product_url": url,
      "inventory.image_url": https(variant.product.featuredImage?.url),
      "inventory.price": str(variant.price),
      "inventory.currency": currency,
    },
  };
}
/** inventory_levels/update: when a location's stock goes from ≤0 (or unknown) to >0, notify each open subscription once. */
export async function handleShopifyInventoryLevelWebhook(
  ctx: ShopifyWebhookContext,
  storeUrl: string,
  database: typeof db = db,
) {
  const payload = ctx.payload as { inventory_item_id?: number | string; location_id?: number | string; available?: number | null };
  const item = str(payload.inventory_item_id);
  if (!/^\d+$/.test(item)) return 0;
  const available = Number(payload.available ?? 0);
  const key = `${item}:${str(payload.location_id)}`;
  const previous = await database.emailAutomationInventoryLevel.findUnique({
    where: { shop_inventoryItemId: { shop: ctx.shop, inventoryItemId: key } },
  });
  await database.emailAutomationInventoryLevel.upsert({
    where: { shop_inventoryItemId: { shop: ctx.shop, inventoryItemId: key } },
    create: { shop: ctx.shop, inventoryItemId: key, available },
    update: { available, updatedAt: new Date() },
  });
  if (available <= 0 || (previous && previous.available > 0) || !ctx.admin) return 0;
  const response = await ctx.admin.graphql(READ_EMAIL_INVENTORY_ITEM_QUERY, {
    variables: { id: `gid://shopify/InventoryItem/${item}` },
  });
  const body = (await response.json()) as {
    data?: { shop?: { currencyCode: string }; inventoryItem?: { variant?: InventoryVariant | null } | null };
    errors?: unknown[];
  };
  if (!response.ok || body.errors?.length) throw new Error("Inventory lookup failed");
  const variant = body.data?.inventoryItem?.variant;
  if (!variant || !VARIANT_GID.test(variant.id)) return 0;
  return fanOutBackInStock(ctx.shop, variant, body.data?.shop?.currencyCode || "", storeUrl, database);
}
export async function fanOutBackInStock(
  shop: string,
  variant: InventoryVariant,
  currency: string,
  storeUrl: string,
  database: typeof db = db,
  now = Date.now(),
) {
  let count = 0;
  for (let page = 0; page < 20; page++) {
    const open = await database.emailAutomationBackInStockSubscription.findMany({
      where: { shop, variantId: variant.id, notifiedAt: null },
      take: 100,
    });
    if (!open.length) break;
    for (const subscription of open) {
      count += await enrollVerifiedEmailEvent(
        mapBackInStockSubscriptionToEmailEvent(subscription, variant, currency, storeUrl, now),
        database,
      );
      await database.emailAutomationBackInStockSubscription.update({
        where: { id: subscription.id },
        data: { notifiedAt: new Date(now) },
      });
    }
  }
  return count;
}
