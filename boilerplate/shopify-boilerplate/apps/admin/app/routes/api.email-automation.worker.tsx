import { runMarketingHistoryRetentionAndSynchronization } from "../features/marketing-history/marketing-history-maintenance-worker.server";
import { timingSafeEqual } from "node:crypto";
import type { ActionFunctionArgs } from "react-router";
import { processPendingEmailSequenceDeliveries } from "../features/email-marketing/email-sequence-enrollment-and-delivery.server";

export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_WORKER_SECRET;
  const token =
    request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (
    !secret ||
    request.method !== "POST" ||
    Buffer.byteLength(token) !== Buffer.byteLength(secret) ||
    !timingSafeEqual(Buffer.from(token), Buffer.from(secret))
  )
    return new Response(null, { status: 401 });
  const result = await processPendingEmailSequenceDeliveries();
  if (process.env.EMAIL_AUTOMATION_SHOP)
    await runMarketingHistoryRetentionAndSynchronization(
      process.env.EMAIL_AUTOMATION_SHOP,
    );
  return Response.json(result);
}
