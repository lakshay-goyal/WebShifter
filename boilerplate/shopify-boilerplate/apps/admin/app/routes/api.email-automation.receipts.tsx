import { recordIncomingEmailQueryMetadata } from "../features/marketing-history/incoming-email-query-capture.server";
import { MarketingHistoryRecordRepository } from "../features/marketing-history/marketing-history-record-repository.server";
import type { ActionFunctionArgs } from "react-router";
import { EmailMessageHistoryLedger } from "../features/marketing-history/email-message-history-ledger.server";
import { parseResendEmailEngagementEvent } from "../features/marketing-history/email-engagement-event-processing";
import { verifyResendWebhookSignatureAndTimestamp } from "../features/marketing-history/resend-webhook-signature-verification.server";
import { getEmailDeliveryCredentials } from "../features/email-marketing/email-runtime-settings.server";
import { SHOPIFY_SHOP_DOMAIN } from "../features/agency-setup/agency-worker-authorization.server";
import { recordEmailEngagementTelemetry } from "../features/agent-telemetry/agent-telemetry-instrumentation.server";
/**
 * Resend webhook. The client registers `/api/email-automation/receipts?shop=<shop>` with that shop's signing
 * secret (setup wizard). Without ?shop the env EMAIL_AUTOMATION_SHOP and EMAIL_AUTOMATION_WEBHOOK_SECRET apply.
 */
export async function action({ request }: ActionFunctionArgs) {
  const requested = new URL(request.url).searchParams.get("shop") || "";
  const shop = requested || process.env.EMAIL_AUTOMATION_SHOP || "";
  if (!SHOPIFY_SHOP_DOMAIN.test(shop) || request.method !== "POST")
    return new Response(null, { status: 503 });
  const secret = (await getEmailDeliveryCredentials(shop)).webhookSecret;
  if (!secret) return new Response(null, { status: 503 });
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
    if (event) {
      await new EmailMessageHistoryLedger(shop).recordEmailEngagementEvent(
        event,
      );
      await recordEmailEngagementTelemetry(shop, event);
    }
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
