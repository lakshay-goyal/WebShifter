import { createHmac, timingSafeEqual } from "node:crypto";
import type { ActionFunctionArgs } from "react-router";
import { MarketingStore } from "../lib/marketing-store.server";
import { issueLink } from "../lib/marketing-links.server";
export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_BRIDGE_SECRET,
    shop = process.env.EMAIL_AUTOMATION_SHOP;
  if (!secret || !shop || request.method !== "POST")
    return new Response(null, { status: 404 });
  const raw = await request.text();
  if (raw.length > 4096) return new Response(null, { status: 413 });
  const signature = request.headers.get("x-agency-email-signature") || "";
  if (
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      createHmac("sha256", secret).update(raw).digest(),
    )
  )
    return new Response(null, { status: 403 });
  try {
    const input = JSON.parse(raw);
    if (
      input.shop !== shop ||
      !Number.isSafeInteger(input.timestamp) ||
      Math.abs(Date.now() - input.timestamp) > 300_000
    )
      return new Response(null, { status: 400 });
    return Response.json(
      await issueLink(new MarketingStore(shop), input.customerId),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      (error as Error).message === "Invalid customer"
    )
      return new Response(null, { status: 400 });
    if ((error as Error).message.includes("one minute"))
      return new Response(null, { status: 429 });
    throw error;
  }
}
