/**
 * Verify server-to-server storefront requests signed (HMAC-SHA256 hex) with the shop's bridge secret: the
 * client's setup-wizard value for the `shop` named in the body, else the EMAIL_AUTOMATION_BRIDGE_SECRET default
 * (bound to EMAIL_AUTOMATION_SHOP when set).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { readAgencyChannelSecret } from "../agency-setup/agency-channel-settings.server";

export type SignedStorefrontRequest =
  | { ok: true; shop: string; payload: unknown }
  | { ok: false; response: Response };

const SHOP = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

function signatureMatches(signature: string, secret: string, body: string) {
  return (
    !!secret &&
    timingSafeEqual(
      Buffer.from(signature, "hex"),
      createHmac("sha256", secret).update(body).digest(),
    )
  );
}

/** Candidate (shop, secret) pairs for a body; the claimed shop is only trusted once its secret verifies. */
export async function resolveEmailBridgeSecrets(
  claimedShop: string,
  env: Record<string, string | undefined> = process.env,
): Promise<{ shop: string; secret: string }[]> {
  const out: { shop: string; secret: string }[] = [];
  const envSecret = env.EMAIL_AUTOMATION_BRIDGE_SECRET || "";
  const envShop = env.EMAIL_AUTOMATION_SHOP || "";
  if (SHOP.test(claimedShop)) {
    const stored = await readAgencyChannelSecret(claimedShop, "email", "bridgeSecret");
    if (stored) out.push({ shop: claimedShop, secret: stored });
    if (envSecret && (!envShop || envShop === claimedShop))
      out.push({ shop: claimedShop, secret: envSecret });
  } else if (envSecret && envShop) out.push({ shop: envShop, secret: envSecret });
  return out;
}

/** The storefront server signs the exact body; browsers never hold the secret or choose the customer ID. */
export async function readSignedEmailStorefrontRequest(
  request: Request,
  maxBytes = 65_536,
): Promise<SignedStorefrontRequest> {
  if (request.method !== "POST")
    return { ok: false, response: new Response(null, { status: 404 }) };
  const body = await request.text();
  if (body.length > maxBytes)
    return { ok: false, response: new Response(null, { status: 413 }) };
  let payload: unknown;
  let parsed = true;
  try {
    payload = JSON.parse(body);
  } catch {
    parsed = false;
  }
  const claimed =
    parsed && payload && typeof payload === "object"
      ? String((payload as { shop?: unknown }).shop || "")
      : "";
  const candidates = await resolveEmailBridgeSecrets(claimed);
  if (!candidates.length)
    return { ok: false, response: new Response(null, { status: 404 }) };
  const signature = request.headers.get("x-agency-email-signature") || "";
  const verified = /^[a-f0-9]{64}$/.test(signature)
    ? candidates.find((c) => signatureMatches(signature, c.secret, body))
    : undefined;
  if (!verified)
    return { ok: false, response: new Response(null, { status: 401 }) };
  if (!parsed)
    return { ok: false, response: new Response(null, { status: 400 }) };
  return { ok: true, shop: verified.shop, payload };
}
