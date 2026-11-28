import { runMarketingHistoryRetentionAndSynchronization } from "../features/marketing-history/marketing-history-maintenance-worker.server";
import type { ActionFunctionArgs } from "react-router";
import { processPendingEmailSequenceDeliveries } from "../features/email-marketing/email-sequence-enrollment-and-delivery.server";
import { deriveDailyEmailTriggers } from "../features/email-marketing/email-derived-trigger-scans.server";
import { authorizeAgencyWorkerRequest } from "../features/agency-setup/agency-worker-authorization.server";
import { recordWorkerHeartbeat } from "../features/agent-telemetry/agent-telemetry.server";

/**
 * Scheduler endpoint. POST ?shop=<shop> with that shop's scheduler secret (setup wizard), or the env
 * EMAIL_AUTOMATION_WORKER_SECRET default. ?mode=derive once a day derives win-back, sunset and birthday enrollments.
 */
export async function action({ request }: ActionFunctionArgs) {
  const auth = await authorizeAgencyWorkerRequest(request, {
    secretEnv: "EMAIL_AUTOMATION_WORKER_SECRET",
    shopEnv: "EMAIL_AUTOMATION_SHOP",
    minLength: 1,
  });
  if (!auth.ok) return auth.response;
  const startedAt = Date.now();
  const shop = auth.shop;
  if (new URL(request.url).searchParams.get("mode") === "derive") {
    if (!shop) return new Response(null, { status: 503 });
    const result = await deriveDailyEmailTriggers(shop);
    await recordWorkerHeartbeat(shop, "email", "derive", startedAt, result);
    return Response.json(result);
  }
  // A shop-scoped call only processes that shop's queue; an unscoped env call keeps processing every shop.
  const result = await processPendingEmailSequenceDeliveries(20, shop ?? undefined);
  if (shop) {
    await runMarketingHistoryRetentionAndSynchronization(shop);
    await recordWorkerHeartbeat(shop, "email", "deliver", startedAt, result);
  }
  return Response.json(result);
}
