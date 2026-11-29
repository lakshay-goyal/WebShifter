/** Verified Shopify sessions own all Premium dashboard requests; no browser receives API tokens. */
import {
  data,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "react-router";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import {
  WhatsAppConversationRecordRepository,
  runWithExclusiveWhatsAppWorkerLock,
} from "../whatsapp-engine/whatsapp-conversation-record-repository.server";
import { recordWhatsAppMarketingConsent } from "../whatsapp-engine/approved-whatsapp-template-campaigns.server";
import {
  applyWhatsAppSupportInboxAction,
  eraseWhatsAppConversationAndHistory,
  recordWhatsAppAuditEvent,
} from "../whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";
import { PremiumPluginConnectionFactory } from "./premium-api-connection.server";
import { premiumOperations } from "./premium-plugin-contracts";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const enabled = !!(
    await new WhatsAppConversationRecordRepository(
      session.shop,
    ).findRecordById<{ enabled: boolean }>("premium:settings")
  )?.enabled;
  let configured = false,
    tenantId = "";
  try {
    tenantId =
      new PremiumPluginConnectionFactory().createConnectionForVerifiedShop(
        session.shop,
      ).tenantId;
    configured = true;
  } catch {
    /* Setup instructions are shown without secret values. */
  }
  return data(
    {
      configured,
      enabled,
      tenantId,
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  // Premium mutations include sending, approval and erasure: restrict them to owner.
  requireSettingsOwner(session);
  if (Number(request.headers.get("content-length") ?? 0) > 128000)
    throw new Response("Request too large", { status: 413 });
  const text = await request.text();
  if (text.length > 128000)
    throw new Response("Request too large", { status: 413 });
  const form = Object.fromEntries(new URLSearchParams(text));
  const store = new WhatsAppConversationRecordRepository(session.shop),
    factory = new PremiumPluginConnectionFactory();
  try {
    const operationId = String(form.operation ?? "");
    if (operationId === "enable" || operationId === "disable") {
      factory.createConnectionForVerifiedShop(session.shop);
      if (operationId === "disable")
        await factory
          .createApiClient(session.shop)
          .executeAllowedOperation("pause", {}, "shopify-owner");
      await runWithExclusiveWhatsAppWorkerLock(store, async () => {
        if (operationId === "enable") {
          for (let offset = 0; ; offset += 1000) {
            const rows = await store.listRecords<{
              campaignId?: string;
              state: string;
            }>("outbox", undefined, 1000, offset);
            if (
              rows.some(
                (row) =>
                  row.value.campaignId &&
                  ["queued", "sending", "held"].includes(row.value.state),
              )
            )
              throw Error(
                "Resolve pending support-inbox campaigns before enabling Premium outreach",
              );
            if (rows.length < 1000) break;
          }
        }
        await store.saveRecord("premium:settings", "premium-settings", "", {
          enabled: operationId === "enable",
        });
      });
      return data(
        { success: true, result: { enabled: operationId === "enable" } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (
      !(await store.findRecordById<{ enabled: boolean }>("premium:settings"))
        ?.enabled
    )
      throw Error("Enable the configured Premium connection first");
    const operation = premiumOperations.find((op) => op.id === operationId);
    if (!operation) throw Error("Choose an available Premium action");
    if (operation.confirm && form.confirm !== "yes")
      throw Error("Confirm this action before continuing");
    const actor = `shopify-owner:${session.onlineAccessInfo?.associated_user.id ?? "owner"}`;
    if (operationId === "handoff" || operationId === "reply")
      await applyWhatsAppSupportInboxAction(
        store,
        String(form.contact_id ?? ""),
        "takeover",
        actor,
      );
    if (operationId === "opt_out")
      await recordWhatsAppMarketingConsent(
        store,
        String(form.contact_id ?? ""),
        false,
        "Premium dashboard marketing opt-out",
        actor,
      );
    const result = await factory
      .createApiClient(session.shop)
      .executeAllowedOperation(operationId, form, actor);
    if (operationId === "erase")
      await eraseWhatsAppConversationAndHistory(
        store,
        String(form.contact_id ?? ""),
      );
    // Releasing Premium does not resume the deterministic bot; its inbox has the explicit resume control.
    await recordWhatsAppAuditEvent(store, "premium." + operationId, actor);
    return data(
      { success: true, result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return data(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Premium operation failed",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
