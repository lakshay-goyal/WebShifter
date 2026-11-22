/** Authenticated read-only export of retained WhatsApp evidence; never exports credentials or bodies. */
import { WhatsAppConversationRecordRepository } from "../whatsapp-support/whatsapp-conversation-record-repository.server";
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { compareWhatsAppSecretsInConstantTime } from "../whatsapp-support/whatsapp-cloud-api-client.server";
import { PremiumPluginConnectionFactory } from "./premium-api-connection.server";
import { PremiumConversationEvidencePageBuilder } from "./premium-evidence-page-builder";
export class PremiumConversationFeedController {
  async respondToAuthorizedFeedRequest(request: Request) {
    try {
      const connection =
        new PremiumPluginConnectionFactory().createConnectionForVerifiedShop(
          process.env.WHATSAPP_PREMIUM_SHOP ?? "",
        );
      const url = new URL(request.url);
      if (
        !compareWhatsAppSecretsInConstantTime(
          request.headers.get("authorization") ?? "",
          `Bearer ${connection.feedToken}`,
        ) ||
        url.searchParams.get("tenant_id") !== connection.tenantId
      )
        return new Response(null, { status: 401 });
      const store = new WhatsAppConversationRecordRepository(connection.shop);
      if (
        !(await store.findRecordById<{ enabled: boolean }>("premium:settings"))
          ?.enabled
      )
        return new Response(null, { status: 409 });
      const account = await store.findRecordById<{ accountKey: string }>(
        "connection",
      );
      if (!account?.accountKey) return new Response(null, { status: 409 });
      const page = await new PremiumConversationEvidencePageBuilder(
        store,
        new MarketingHistoryRecordRepository(connection.shop),
      ).collectEvidencePage(
        connection.tenantId,
        account.accountKey,
        url.searchParams.get("cursor"),
      );
      return Response.json(page, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json(
        { error: "Premium feed unavailable or invalid cursor" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }
}
