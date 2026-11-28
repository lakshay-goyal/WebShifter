import { gql } from "@shopify/hydrogen/customer-account";
import type { CustomerAccount } from "~/lib/customer-account";
import type { Env } from "~/lib/env";

const BUYER = gql(`query EmailAutomationBuyer { customer { id } }`);
export type EmailCartLine = { quantity: number; cost?: { amountPerQuantity?: { amount: string } }; merchandise?: { title?: string; image?: { url?: string } | null; product?: { id?: string; title?: string; onlineStoreUrl?: string | null; handle?: string } } };
export type EmailCart = { id: string; totalQuantity: number; cost?: { totalAmount?: { amount: string; currencyCode: string } }; lines?: { nodes?: EmailCartLine[] } };
type EmailEventValue = string | Record<string, string>[];
/** Server calls only. Never pass a customer ID or event values supplied by a browser. */
export async function recordAuthenticatedEmailEvent(env: Env, customerId: string, event = "customer.login", subject = `customer:${customerId.split("/").pop()}`, values: Record<string, EmailEventValue> = {}): Promise<void> {
  const body = JSON.stringify({ shop: env.EMAIL_AUTOMATION_SHOP, customerId, event, subject, values, timestamp: Date.now() });
  if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId)) return;
  await postSignedEmailBridgeRequest(env, "/api/email-automation/event", body);
}
/** POST a body signed with the bridge secret; retries 408/429/5xx three times with backoff. Server calls only. */
async function postSignedEmailBridgeRequest(env: Env, path: string, body: string): Promise<void> {
  if (!env.EMAIL_AUTOMATION_APP_URL || !env.EMAIL_AUTOMATION_BRIDGE_SECRET || !env.EMAIL_AUTOMATION_SHOP) return;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.EMAIL_AUTOMATION_BRIDGE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const endpoint = new URL(path, env.EMAIL_AUTOMATION_APP_URL);
  if (endpoint.protocol !== "https:") throw new Error("Email automation app URL must use HTTPS");
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", "x-agency-email-signature": signature }, body, signal: AbortSignal.timeout(5000) });
      if (response.ok) return;
      if (response.status < 500 && response.status !== 429 && response.status !== 408) throw new Error(`Email automation bridge rejected the event (${response.status})`);
      if (attempt === 2) throw new Error(`Email automation bridge unavailable (${response.status})`);
    } catch (error) {
      if (attempt === 2 || (error as Error).message.includes("rejected the event")) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
  }
}
/** A Customer Account API response proves who owns the current session. No email matching. */
export async function verifiedEmailBuyer(account: CustomerAccount | null): Promise<string | undefined> {
  if (!account) return;
  const accessToken = await account.session.getAccessToken(account.sessionManager, account.requestContext);
  if (!accessToken) return;
  const { data, errors } = await account.client.graphql(BUYER, { accessToken });
  if (errors?.length) throw new Error("Cannot verify email event buyer");
  return data?.customer?.id;
}
export async function recordAuthenticatedCartEvent(env: Env, request: Request, account: CustomerAccount | null, cart: EmailCart, event: "cart.updated" | "checkout.started") {
  if (!env.EMAIL_AUTOMATION_APP_URL) return;
  const customerId = await verifiedEmailBuyer(account);
  if (!customerId || !cart?.id || !Number.isInteger(cart.totalQuantity)) return;
  const scope = event.split(".")[0];
  // Cart IDs can contain bearer secrets. Persist only a digest and a public recovery URL.
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cart.id))), (b) => b.toString(16).padStart(2, "0")).join("");
  const activityId = `${digest}:${crypto.randomUUID()}`;
  const values = { [`${scope}.id`]: activityId, [`${scope}.line_items_count`]: String(cart.totalQuantity), [`${scope}.recovery_url`]: new URL("/cart", request.url).href,
    [`${scope}.total_price`]: cart.cost?.totalAmount?.amount || "", [`${scope}.currency`]: cart.cost?.totalAmount?.currencyCode || "" } as Record<string, EmailEventValue>;
  // Optional: carts queried with lines supply the template loop and cancel browse abandonment for carted products.
  const lines = (cart.lines?.nodes || []).slice(0, 50);
  if (lines.length) {
    const origin = new URL(request.url).origin;
    values[`${scope}.line_items`] = lines.map((l) => ({ title: l.merchandise?.product?.title || l.merchandise?.title || "", variant_title: l.merchandise?.title === "Default Title" ? "" : l.merchandise?.title || "", quantity: String(l.quantity),
      price: l.cost?.amountPerQuantity?.amount || "0", image_url: /^https:\/\//.test(l.merchandise?.image?.url || "") ? l.merchandise!.image!.url! : "",
      url: l.merchandise?.product?.onlineStoreUrl || (l.merchandise?.product?.handle ? `${origin}/products/${l.merchandise.product.handle}` : `${origin}/cart`) }));
    values[`${scope}.product_ids`] = [...new Set(lines.map((l) => l.merchandise?.product?.id?.split("/").pop() || "").filter(Boolean))].join(",");
  }
  await recordAuthenticatedEmailEvent(env, customerId, event, `${scope}:${activityId}`, values);
}

/** Browse abandonment: record a product view for the signed-in customer (server call from the product route). */
export async function recordAuthenticatedProductView(env: Env, account: CustomerAccount | null, product: { id: string; title: string; url: string; imageUrl?: string; price?: string; currency: string }) {
  if (!env.EMAIL_AUTOMATION_APP_URL) return;
  const customerId = await verifiedEmailBuyer(account);
  if (!customerId) return;
  await postSignedEmailBridgeRequest(env, "/api/email-automation/product-view", JSON.stringify({ shop: env.EMAIL_AUTOMATION_SHOP, customerId, timestamp: Date.now(), product }));
}
/** Back in stock: subscribe the signed-in customer to a sold-out variant. */
export async function subscribeAuthenticatedBackInStock(env: Env, account: CustomerAccount | null, productId: string, variantId: string) {
  if (!env.EMAIL_AUTOMATION_APP_URL) return false;
  const customerId = await verifiedEmailBuyer(account);
  if (!customerId) return false;
  await postSignedEmailBridgeRequest(env, "/api/email-automation/notify-me", JSON.stringify({ shop: env.EMAIL_AUTOMATION_SHOP, customerId, productId, variantId, timestamp: Date.now() }));
  return true;
}
