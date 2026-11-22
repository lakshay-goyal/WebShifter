import { recordIncomingEmailQueryMetadata } from "../features/marketing-history/incoming-email-query-capture.server";
import { MarketingHistoryRecordRepository } from "../features/marketing-history/marketing-history-record-repository.server";
import type { ActionFunctionArgs } from "react-router";
import { EmailMessageHistoryLedger } from "../features/marketing-history/email-message-history-ledger.server";
import { parseResendEmailEngagementEvent } from "../features/marketing-history/email-engagement-event-processing";
import { verifyResendWebhookSignatureAndTimestamp } from "../features/marketing-history/resend-webhook-signature-verification.server";
export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_WEBHOOK_SECRET || "",
    shop = process.env.EMAIL_AUTOMATION_SHOP || "";
  if (!shop || !secret || request.method !== "POST")
    return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length") || 0) > 1_000_000)
    return new Response(null, { status: 413 });
  const raw = await request.text();
  if (!verifyResendWebhookSignatureAndTimestamp(raw, request.headers, secret))
    return new Response(null, { status: 403 });
  try {
    const input = JSON.parse(raw);
    if (
      await recordIncomingEmailQueryMetadata(
        new MarketingHistoryRecordRepository(shop),
        input,
      )
    )
      return new Response(null, { status: 204 });
    const event = parseResendEmailEngagementEvent(
      input,
      request.headers.get("svix-id")!,
    );
    if (event)
      await new EmailMessageHistoryLedger(shop).recordEmailEngagementEvent(
        event,
      );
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
