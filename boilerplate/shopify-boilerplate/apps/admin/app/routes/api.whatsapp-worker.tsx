import type { ActionFunctionArgs } from "react-router";
import { WhatsAppConversationRecordRepository } from "../features/whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  processPendingWhatsAppMessages,
  eraseExpiredWhatsAppConversationHistory,
} from "../features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server";
import { compareWhatsAppSecretsInConstantTime } from "../features/whatsapp-support/whatsapp-cloud-api-client.server";
export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.WHATSAPP_WORKER_SECRET ?? "";
  if (
    request.method !== "POST" ||
    secret.length < 24 ||
    !compareWhatsAppSecretsInConstantTime(
      request.headers.get("authorization") ?? "",
      `Bearer ${secret}`,
    )
  )
    return new Response(null, { status: 401 });
  // Explicit configured installation; browser input never chooses a worker's tenant.
  const shop = process.env.WHATSAPP_SHOP ?? "";
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    return Response.json(
      { error: "Configure WHATSAPP_SHOP for this client deployment" },
      { status: 503 },
    );
  try {
    const store = new WhatsAppConversationRecordRepository(shop),
      result = await processPendingWhatsAppMessages(store, shop);
    await eraseExpiredWhatsAppConversationHistory(store);
    return Response.json(result);
  } catch {
    return Response.json(
      { error: "Worker held or unavailable; inspect the owner dashboard" },
      { status: 503 },
    );
  }
}
