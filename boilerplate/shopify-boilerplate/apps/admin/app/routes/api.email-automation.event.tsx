import { createHmac, timingSafeEqual } from "node:crypto";
import type { ActionFunctionArgs } from "react-router";
import {
  enrollCustomerInMatchingEmailSequences,
  isAuthenticatedEmailAutomationEvent,
} from "../features/email-marketing/email-sequence-enrollment-and-delivery.server";

export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_BRIDGE_SECRET;
  const shop = process.env.EMAIL_AUTOMATION_SHOP;
  if (!secret || !shop || request.method !== "POST")
    return new Response(null, { status: 404 });
  const body = await request.text();
  if (body.length > 65_536) return new Response(null, { status: 413 });
  const signature = request.headers.get("x-agency-email-signature") || "";
  if (
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      createHmac("sha256", secret).update(body).digest(),
    )
  )
    return new Response(null, { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!isAuthenticatedEmailAutomationEvent(payload, shop))
    return new Response(null, { status: 400 });
  const { capturePremiumVerifiedAutomationEvent } =
    await import("../features/email-agent-premium/premium-lifecycle-integration.server");
  await capturePremiumVerifiedAutomationEvent(shop, payload);
  return Response.json({
    queued: await enrollCustomerInMatchingEmailSequences(payload),
  });
}
