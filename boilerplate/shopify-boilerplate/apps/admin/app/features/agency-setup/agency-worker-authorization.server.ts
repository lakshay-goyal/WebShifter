/**
 * Scheduler authorization for worker endpoints. A scheduler calls `?shop=<shop>` with that shop's scheduler
 * secret (generated in /app/setup, stored encrypted). Env secrets remain agency defaults: valid for the
 * env-bound shop, or for an unscoped run when no shop is given.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readAgencyChannelSecret } from "./agency-channel-settings.server";

export const SHOPIFY_SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

/** Constant-time comparison over hashes so unequal lengths do not leak timing. */
export function agencySecretsEqual(provided: string, expected: string) {
  if (!provided || !expected) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) && provided.length === expected.length;
}

export function generateAgencySchedulerSecret() {
  return randomBytes(32).toString("base64url");
}

export type AgencyWorkerAuthorization =
  | { ok: true; shop: string | null; via: "shop-secret" | "environment" }
  | { ok: false; response: Response };

export async function authorizeAgencyWorkerRequest(
  request: Request,
  defaults: { secretEnv: string; shopEnv: string; minLength?: number },
  env: Record<string, string | undefined> = process.env,
): Promise<AgencyWorkerAuthorization> {
  const denied = { ok: false as const, response: new Response(null, { status: 401 }) };
  if (request.method !== "POST") return denied;
  const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!token) return denied;
  const shop = new URL(request.url).searchParams.get("shop") || "";
  if (shop && !SHOPIFY_SHOP_DOMAIN.test(shop))
    return { ok: false, response: new Response(null, { status: 400 }) };
  const envSecret = env[defaults.secretEnv] || "";
  const envShop = env[defaults.shopEnv] || "";
  const envUsable = envSecret.length >= (defaults.minLength ?? 24);
  if (shop) {
    const stored = await readAgencyChannelSecret(shop, "scheduler", "schedulerSecret");
    if (stored && agencySecretsEqual(token, stored))
      return { ok: true, shop, via: "shop-secret" };
    if (envUsable && (!envShop || envShop === shop) && agencySecretsEqual(token, envSecret))
      return { ok: true, shop, via: "environment" };
    return denied;
  }
  if (envUsable && agencySecretsEqual(token, envSecret))
    return { ok: true, shop: envShop || null, via: "environment" };
  return denied;
}
