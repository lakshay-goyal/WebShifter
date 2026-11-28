/** Authorize and process whatsapp-support dashboard reads and writes. */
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
import {
  createApprovedWhatsAppCampaignReview,
  recordWhatsAppMarketingConsent,
} from "./approved-whatsapp-template-campaigns.server";
import {
  decryptWhatsAppCloudApiCredentials,
  parseWhatsAppCloudApiCredentials,
  requestWhatsAppGraphApi,
  verifyWhatsAppBusinessAccountCredentials,
  type WhatsAppBusinessAccountConnection,
} from "./whatsapp-cloud-api-client.server";
import { parseWhatsAppRuntimeSettingsForm } from "./whatsapp-runtime-settings-form";
import { readAgencyChannelSecret } from "../agency-setup/agency-channel-settings.server";
import {
  WhatsAppConversationRecordRepository,
  runWithExclusiveWhatsAppWorkerLock,
} from "./whatsapp-conversation-record-repository.server";
import {
  applyWhatsAppSupportInboxAction,
  disconnectWhatsAppBusinessAccount,
  loadWhatsAppRuntimeSettings,
  saveWhatsAppRuntimeSettings,
  eraseWhatsAppConversationAndHistory,
  publishSavedWhatsAppWorkflowDraft,
  queueReviewedWhatsAppTemplateCampaign,
  recordWhatsAppAuditEvent,
  recoverInterruptedWhatsAppWorker,
  saveWhatsAppBusinessAccountConnection,
  saveWhatsAppWorkflowDraft,
  setWhatsAppChatbotSendingEnabled,
  type WhatsAppConversationMessage,
  type WhatsAppSupportConversation,
  type WhatsAppWorkflowDraft,
} from "./whatsapp-workflow-and-message-orchestration.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const store = new WhatsAppConversationRecordRepository(session.shop),
    url = new URL(request.url);
  const connection =
      await store.findRecordById<WhatsAppBusinessAccountConnection>(
        "connection",
      ),
    credentials = connection
      ? decryptWhatsAppCloudApiCredentials(connection.credentials, session.shop)
      : null;
  const draft = await store.findRecordById<WhatsAppWorkflowDraft>("draft"),
    published = await store.findRecordById<{ id: string }>("published");
  const page = Math.max(
      0,
      Math.min(10000, Number(url.searchParams.get("page")) || 0),
    ),
    messagePage = Math.max(
      0,
      Math.min(10000, Number(url.searchParams.get("messagePage")) || 0),
    );
  const conversations = await store.listRecords<WhatsAppSupportConversation>(
      "conversation",
      undefined,
      30,
      page * 30,
    ),
    selected = url.searchParams.get("conversation") ?? conversations[0]?.id;
  const conversation = selected
    ? await store.findRecordById<WhatsAppSupportConversation>(selected)
    : null;
  if (selected && !selected.startsWith("conversation:"))
    throw new Response("Invalid conversation", { status: 400 });
  const messages = conversation
      ? await store.listRecords<WhatsAppConversationMessage>(
          "message",
          conversation.id,
          50,
          messagePage * 50,
        )
      : [],
    queries = conversation
      ? await store.listRecords<{
          text: string;
          status: string;
          resolution: string;
        }>("query", conversation.id, 50, messagePage * 50)
      : [];
  return data(
    {
      reviews: (
        await store.listRecords<any>("campaign-review", undefined, 10)
      ).map((r) => r.value),
      campaigns: (await store.listRecords<any>("campaign", undefined, 20)).map(
        (r) => r.value,
      ),
      draft,
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
      published,
      page,
      messagePage,
      conversations,
      conversation,
      messages,
      queries,
      locked: !!(await store.findRecordById("lock")),
      runtimeSettings: await loadWhatsAppRuntimeSettings(store),
      connection: connection
        ? {
            active: connection.active,
            verifiedAt: connection.verifiedAt,
            webhookVerifiedAt: connection.webhookVerifiedAt,
            subscribedAt: connection.subscribedAt,
            retentionDays: connection.retentionDays,
            phoneLabel: connection.phoneLabel,
          }
        : null,
      setup:
        credentials && session.onlineAccessInfo?.associated_user.account_owner
          ? {
              appId: credentials.appId,
              wabaId: credentials.wabaId,
              phoneId: credentials.phoneId,
              apiVersion: credentials.apiVersion,
              verifyToken: credentials.verifyToken,
            }
          : null,
      webhook: `${process.env.SHOPIFY_APP_URL?.replace(/\/$/, "") ?? ""}/api/whatsapp/${session.shop}`,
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
  if (
    [
      "connection",
      "verify",
      "subscribe",
      "disconnect",
      "recover",
      "runtime-settings",
    ].includes(intent)
  )
    requireSettingsOwner(session);
  try {
    if (intent === "consent")
      await recordWhatsAppMarketingConsent(
        store,
        String(form.get("conversationId") || ""),
        form.get("optedIn") === "yes",
        String(form.get("evidence") || ""),
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "review-campaign")
      await createApprovedWhatsAppCampaignReview(
        store,
        {
          name: String(form.get("templateName") || ""),
          language: String(form.get("language") || ""),
          body: String(form.get("bodyParameters") || "")
            .split(/\r?\n/)
            .map((value) => value.trim())
            .filter(Boolean),
          header: String(form.get("headerParameter") || ""),
          recipients: String(form.get("recipients") || "")
            .split(/\s+/)
            .filter(Boolean),
        },
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "queue-campaign")
      await queueReviewedWhatsAppTemplateCampaign(
        store,
        String(form.get("reviewId") || ""),
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "pause-campaign")
      await runWithExclusiveWhatsAppWorkerLock(store, async () => {
        const id = String(form.get("reviewId") || ""),
          campaign = await store.findRecordById<any>(`campaign:${id}`);
        if (!campaign) throw Error("Campaign not found");
        await store.saveRecord(`campaign:${id}`, "campaign", "", {
          ...campaign,
          active: false,
        });
      });
    else if (intent === "connection") {
      if (form.get("retentionConfirmed") !== "yes")
        throw new Error(
          "Confirm that the selected retention period matches your privacy policy",
        );
      const old =
        await store.findRecordById<WhatsAppBusinessAccountConnection>(
          "connection",
        );
      const credentials = parseWhatsAppCloudApiCredentials(
        form,
        old
          ? decryptWhatsAppCloudApiCredentials(old.credentials, session.shop)
          : undefined,
      );
      await saveWhatsAppBusinessAccountConnection(
        store,
        session.shop,
        credentials,
        Number(form.get("retentionDays")),
      );
    } else if (intent === "verify" || intent === "subscribe")
      await runWithExclusiveWhatsAppWorkerLock(store, async () => {
        const connection =
          await store.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
        if (!connection) throw new Error("Save the connection first");
        const credentials = decryptWhatsAppCloudApiCredentials(
          connection.credentials,
          session.shop,
        );
        if (intent === "verify") {
          connection.phoneLabel =
            await verifyWhatsAppBusinessAccountCredentials(credentials);
          connection.verifiedAt = Date.now();
        } else {
          if (!connection.verifiedAt)
            throw new Error("Verify credentials first");
          const result = await requestWhatsAppGraphApi(
            credentials,
            `${credentials.wabaId}/subscribed_apps`,
            "POST",
          );
          if (result.success !== true)
            throw new Error("Meta did not confirm the subscription");
          connection.subscribedAt = Date.now();
        }
        await store.saveRecord("connection", "connection", "", connection);
        await recordWhatsAppAuditEvent(store, `connection.${intent}`, "owner");
      });
    else if (intent === "save") {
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
      if (
        intent === "activate" &&
        !/^https:\/\//.test(process.env.SHOPIFY_APP_URL ?? "")
      )
        throw new Error(
          "Configure a public HTTPS SHOPIFY_APP_URL before activation",
        );
      if (
        intent === "activate" &&
        !(await readAgencyChannelSecret(session.shop, "scheduler", "schedulerSecret")) &&
        ((process.env.WHATSAPP_WORKER_SECRET ?? "").length < 24 ||
          process.env.WHATSAPP_SHOP !== session.shop)
      )
        throw new Error(
          "Generate the scheduler secret in Agents setup and schedule the WhatsApp worker first",
        );
      await setWhatsAppChatbotSendingEnabled(store, intent === "activate");
    } else if (intent === "disconnect") {
      await disconnectWhatsAppBusinessAccount(store);
    } else if (["takeover", "resolve", "resume", "reply"].includes(intent))
      await applyWhatsAppSupportInboxAction(
        store,
        String(form.get("conversationId") ?? ""),
        intent,
        String(session.onlineAccessInfo?.associated_user.id ?? "owner"),
        String(form.get("text") ?? ""),
      );
    else if (intent === "erase") {
      if (form.get("eraseConfirmed") !== "yes")
        throw new Error(
          "Confirm erasure of this conversation and its messages",
        );
      await eraseWhatsAppConversationAndHistory(
        store,
        String(form.get("conversationId") ?? ""),
      );
    } else if (intent === "recover") {
      if (form.get("recoveryConfirmed") !== "yes")
        throw new Error(
          "Confirm the previous worker is stopped and delivery was checked",
        );
      await recoverInterruptedWhatsAppWorker(store);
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
