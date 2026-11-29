import type { ActionFunctionArgs } from "react-router";
import { WhatsAppConversationRecordRepository } from "../features/whatsapp-engine/whatsapp-conversation-record-repository.server";
import {
  processPendingWhatsAppMessages,
  eraseExpiredWhatsAppConversationHistory,
} from "../features/whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";
import { authorizeAgencyWorkerRequest } from "../features/agency-setup/agency-worker-authorization.server";
import { recordAgentEvent, recordWorkerHeartbeat } from "../features/agent-telemetry/agent-telemetry.server";
/**
 * Scheduler endpoint. POST ?shop=<shop> with that shop's scheduler secret (setup wizard), or the env
 * WHATSAPP_WORKER_SECRET default bound to WHATSAPP_SHOP. Browser input never chooses a worker's tenant.
 */
export async function action({ request }: ActionFunctionArgs) {
  const auth = await authorizeAgencyWorkerRequest(request, {
    secretEnv: "WHATSAPP_WORKER_SECRET",
    shopEnv: "WHATSAPP_SHOP",
    minLength: 24,
  });
  if (!auth.ok) return auth.response;
  const shop = auth.shop || "";
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    return Response.json(
      { error: "Call the worker with ?shop=<shop> or configure WHATSAPP_SHOP" },
      { status: 503 },
    );
  const startedAt = Date.now();
  try {
    const store = new WhatsAppConversationRecordRepository(shop),
      result = await processPendingWhatsAppMessages(store, shop);
    await eraseExpiredWhatsAppConversationHistory(store);
    await recordWorkerHeartbeat(shop, "whatsapp", "process", startedAt, result);
    return Response.json(result);
  } catch (error) {
    await recordAgentEvent({
      tenant: shop,
      agent: "whatsapp",
      type: "error",
      attrs: { code: "worker_unavailable", message: String((error as Error)?.message || "").slice(0, 200) },
    });
    return Response.json(
      { error: "Worker held or unavailable; inspect the owner dashboard" },
      { status: 503 },
    );
  }
}
