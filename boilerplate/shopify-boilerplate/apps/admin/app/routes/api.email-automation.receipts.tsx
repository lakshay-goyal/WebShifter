import { receiveIncoming } from "../lib/marketing-incoming.server";
import { MarketingStore } from "../lib/marketing-store.server";
import type { ActionFunctionArgs } from "react-router";
import {
  EmailLedger,
  normalizeReceipt,
  verifyReceipt,
} from "../lib/marketing.server";
export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_WEBHOOK_SECRET || "",
    shop = process.env.EMAIL_AUTOMATION_SHOP || "";
  if (!shop || !secret || request.method !== "POST")
    return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length") || 0) > 1_000_000)
    return new Response(null, { status: 413 });
  const raw = await request.text();
  if (!verifyReceipt(raw, request.headers, secret))
    return new Response(null, { status: 403 });
  try {
    const input = JSON.parse(raw);
    if (await receiveIncoming(new MarketingStore(shop), input))
      return new Response(null, { status: 204 });
    const event = normalizeReceipt(input, request.headers.get("svix-id")!);
    if (event) await new EmailLedger(shop).receive(event);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      (error as Error).message === "Invalid email event"
    )
      return new Response(null, { status: 400 });
    throw error; // Non-2xx requests are retried by the provider.
  }
}
