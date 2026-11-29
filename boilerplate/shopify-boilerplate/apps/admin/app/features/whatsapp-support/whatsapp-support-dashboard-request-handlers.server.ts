/** Authorize and process the one-time WhatsApp chatbot dashboard (/app/whatsapp): flow builder, chatbot settings
 * and activate/pause. Connection, inbox and campaigns live in the engine dashboard at /app/whatsapp-inbox. */
import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { requireSettingsOwner } from "../../lib/settings.server";
import { authenticate } from "../../shopify.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import type { WhatsAppBusinessAccountConnection } from "../whatsapp-engine/whatsapp-cloud-api-client.server";
import { WhatsAppConversationRecordRepository } from "../whatsapp-engine/whatsapp-conversation-record-repository.server";
import { requireWhatsAppSendingEnvironment } from "../whatsapp-engine/whatsapp-connection-and-inbox-dashboard-request-handlers.server";
import { parseWhatsAppRuntimeSettingsForm } from "./whatsapp-runtime-settings-form";
import {
  loadWhatsAppRuntimeSettings,
  publishSavedWhatsAppWorkflowDraft,
  saveWhatsAppRuntimeSettings,
  saveWhatsAppWorkflowDraft,
  setWhatsAppChatbotSendingEnabled,
  type WhatsAppWorkflowDraft,
} from "./whatsapp-workflow-and-message-orchestration.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const store = new WhatsAppConversationRecordRepository(session.shop);
  const connection =
    await store.findRecordById<WhatsAppBusinessAccountConnection>("connection");
  return data(
    {
      draft: await store.findRecordById<WhatsAppWorkflowDraft>("draft"),
      published: await store.findRecordById<{ id: string }>("published"),
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
      runtimeSettings: await loadWhatsAppRuntimeSettings(store),
      connection: connection
        ? {
            active: connection.active,
            verifiedAt: connection.verifiedAt,
            webhookVerifiedAt: connection.webhookVerifiedAt,
            subscribedAt: connection.subscribedAt,
            phoneLabel: connection.phoneLabel,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  if (Number(request.headers.get("content-length") ?? 0) > 3_000_000)
    return data({ ok: false, message: "Upload exceeds 3 MB" }, { status: 413 });
  const store = new WhatsAppConversationRecordRepository(session.shop),
    form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "runtime-settings") requireSettingsOwner(session);
  try {
    if (intent === "save") {
      const file = form.get("bundleFile");
      if (file instanceof File && file.size > 2_000_000)
        throw new Error("Choose a bundle below 2 MB");
      const source =
        file instanceof File && file.size > 0
          ? await file.text()
          : String(form.get("payload") ?? "");
      await saveWhatsAppWorkflowDraft(
        store,
        JSON.parse(source),
        String(form.get("etag") ?? ""),
        file instanceof File && file.size > 0 ? { importedFrom: `upload:${file.name}` } : {},
      );
    } else if (intent === "runtime-settings")
      await saveWhatsAppRuntimeSettings(
        store,
        parseWhatsAppRuntimeSettingsForm(form),
      );
    else if (intent === "publish")
      await publishSavedWhatsAppWorkflowDraft(
        store,
        String(form.get("etag") ?? ""),
      );
    else if (intent === "activate" || intent === "pause") {
      if (intent === "activate")
        await requireWhatsAppSendingEnvironment(session.shop);
      await setWhatsAppChatbotSendingEnabled(store, intent === "activate");
    } else throw new Error("Unknown WhatsApp action");
    return data({
      ok: true,
      message: "Saved. The dashboard shows the current stored state.",
    });
  } catch (error) {
    return data(
      { ok: false, message: (error as Error).message },
      { status: 400 },
    );
  }
}
