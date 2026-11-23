import { gql } from "@shopify/hydrogen/customer-account";
import type { CustomerAccount } from "~/lib/customer-account";
import type { Env } from "~/lib/env";

const BUYER = gql(`query EmailAutomationBuyer { customer { id } }`);
export type EmailCart = { id: string; totalQuantity: number; cost?: { totalAmount?: { amount: string; currencyCode: string } } };
/** Server calls only. Never pass a customer ID or event values supplied by a browser. */
export async function recordAuthenticatedEmailEvent(env: Env, customerId: string, event = "customer.login", subject = `customer:${customerId.split("/").pop()}`, values: Record<string, string> = {}): Promise<void> {
  if (!env.EMAIL_AUTOMATION_APP_URL || !env.EMAIL_AUTOMATION_BRIDGE_SECRET || !env.EMAIL_AUTOMATION_SHOP) return;
  if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId)) return;
  const body = JSON.stringify({ shop: env.EMAIL_AUTOMATION_SHOP, customerId, event, subject, values, timestamp: Date.now() });
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.EMAIL_AUTOMATION_BRIDGE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const endpoint = new URL("/api/email-automation/event", env.EMAIL_AUTOMATION_APP_URL);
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
    [`${scope}.total_price`]: cart.cost?.totalAmount?.amount || "", [`${scope}.currency`]: cart.cost?.totalAmount?.currencyCode || "" };
  await recordAuthenticatedEmailEvent(env, customerId, event, `${scope}:${activityId}`, values);
}
