/** Authorize and process marketing-history dashboard reads and writes. */
import { getAgentReportingTimezone } from "../agent-telemetry/agent-telemetry.server";
import { getEmailDeliveryCredentials } from "../email-marketing/email-runtime-settings.server";
import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { requireSettingsOwner } from "../../lib/settings.server";
import { authenticate } from "../../shopify.server";
import { WhatsAppConversationRecordRepository } from "../whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  listIncomingEmailQueriesForReport,
  listRecordedEmailsForReport,
  loadCustomerMarketingHistoryReport,
  parseMarketingReportFilters,
} from "./customer-marketing-report-queries.server";
import { EmailMessageHistoryLedger } from "./email-message-history-ledger.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "./marketing-dashboard-permissions.server";
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
import { saveAndVerifyShopifyCustomerMarketingSummary } from "./shopify-customer-summary-synchronization.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const url = new URL(request.url),
    filters = parseMarketingReportFilters(
      url,
      await getAgentReportingTimezone(session.shop),
    );
  if (url.searchParams.get("export") === "yes") {
    const store = new MarketingHistoryRecordRepository(session.shop);
    async function* streamMatchingMarketingHistoryRecords() {
      for (let offset = 0; ; offset += 100) {
        const rows = await listRecordedEmailsForReport(
          session.shop,
          filters,
          offset,
          100,
        );
        for (const row of rows) {
          yield JSON.stringify({ type: "message", value: row }) + "\n";
          for (let page = 0; ; page += 1000) {
            const events = await store.listRecords("event", row.id, 1000, page);
            for (const e of events)
              yield JSON.stringify({
                type: "event",
                messageId: row.id,
                value: e.value,
              }) + "\n";
            if (events.length < 1000) break;
          }
        }
        if (rows.length < 100) break;
      }
      for (let offset = 0; ; offset += 1000) {
        const rows = await listIncomingEmailQueriesForReport(
          session.shop,
          filters,
          offset,
          1000,
        );
        for (const row of rows)
          if (
            row.value.receivedAt >= filters.from &&
            row.value.receivedAt <= filters.to
          )
            yield JSON.stringify({ type: "incoming", value: row.value }) + "\n";
        if (rows.length < 1000) break;
      }
    }
    const iterator = streamMatchingMarketingHistoryRecords();
    return new Response(
      new ReadableStream({
        async pull(controller) {
          try {
            const next = await iterator.next();
            if (next.done) controller.close();
            else controller.enqueue(new TextEncoder().encode(next.value));
          } catch (error) {
            controller.error(error);
          }
        },
        async cancel() {
          await iterator.return();
        },
      }),
      {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Content-Disposition":
            "attachment; filename=marketing-history.ndjson",
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
  const report = await loadCustomerMarketingHistoryReport(
    session.shop,
    filters,
    url.searchParams.get("message") || "",
  );
  return data(
    {
      ...report,
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
      settings: await new MarketingHistoryRecordRepository(
        session.shop,
      ).findRecordById<{
        retentionDays: number;
        nativeSync?: boolean;
      }>("settings"),
      providerReady: !!(await getEmailDeliveryCredentials(session.shop))
        .webhookSecret,
      incoming: (
        await listIncomingEmailQueriesForReport(
          session.shop,
          filters,
          filters.page * 50,
        )
      ).map((r) => ({ key: r.id, ...r.value })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session, admin } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  const form = await request.formData(),
    intent = String(form.get("intent") || ""),
    store = new MarketingHistoryRecordRepository(session.shop);
  try {
    if (["grant", "revoke", "settings"].includes(intent)) {
      requireSettingsOwner(session);
      if (intent === "settings") {
        const retentionDays = Number(form.get("retentionDays"));
        if (
          !Number.isSafeInteger(retentionDays) ||
          retentionDays < 1 ||
          retentionDays > 3650
        )
          throw Error("Choose retention from 1 to 3650 days");
        const nativeSync = form.get("nativeSync") === "yes";
        if (
          nativeSync &&
          !session.scope?.split(",").includes("write_customers")
        )
          throw Error(
            "Reauthorize this app with write_customers before enabling Shopify customer summaries",
          );
        await store.saveRecord("settings", "settings", "", {
          retentionDays,
          nativeSync,
        });
      } else {
        const userId = String(form.get("userId") || "");
        if (!/^\d{1,20}$/.test(userId))
          throw Error("Enter the staff Shopify user ID");
        if (intent === "grant")
          await store.saveRecord(`grant:${userId}`, "grant", userId, {
            userId,
          });
        else await store.deleteRecordById(`grant:${userId}`);
      }
    } else if (intent === "erase-incoming") {
      const id = String(form.get("incomingId") || ""),
        m = await store.findRecordById<any>(id);
      if (!id.startsWith("incoming:") || !m || form.get("confirmed") !== "yes")
        throw Error("Confirm incoming query erasure");
      const { hashMarketingRecordIdentifier: digest } =
        await import("./marketing-record-identifier-hashing.server");
      await store.saveRecord(
        `erased-incoming:${digest(m.id)}`,
        "tombstone",
        "",
        {
          at: Date.now(),
        },
      );
      await store.deleteRecordById(id);
    } else if (intent === "link-incoming") {
      const id = String(form.get("incomingId") || ""),
        m = await store.findRecordById<any>(id),
        customerId = String(form.get("customerId") || "");
      if (
        !id.startsWith("incoming:") ||
        !m ||
        !/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId) ||
        form.get("verified") !== "yes"
      )
        throw Error("Verify the incoming sender and customer account first");
      const response = await admin.graphql(
        `#graphql\nquery MarketingCustomer($id:ID!){customer(id:$id){id}}`,
        { variables: { id: customerId } },
      );
      const body = (await response.json()) as {
        errors?: unknown[];
        data?: { customer?: { id: string } };
      };
      if (
        !response.ok ||
        body.errors?.length ||
        body.data?.customer?.id !== customerId
      )
        throw Error("Customer not found in this store");
      await store.saveRecord(id, "incoming", customerId, {
        ...m,
        customerId,
        linkedBy: String(
          session.onlineAccessInfo?.associated_user.id || "owner",
        ),
        linkMethod: "staff_verified",
      });
    } else if (intent === "retry-incoming") {
      const id = String(form.get("incomingId") || ""),
        row = await store.findRecordById<any>(id);
      if (!id.startsWith("incoming:") || !row)
        throw Error("Incoming message not found");
      await store.saveRecord(id, "incoming", row.customerId || "", {
        ...row,
        status: "pending",
        attempts: 0,
      });
    } else if (intent === "sync-native") {
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
        throw Error("Enter a customer GID");
      await saveAndVerifyShopifyCustomerMarketingSummary(
        session.shop,
        customerId,
        admin,
      );
    } else if (intent === "link" || intent === "unlink") {
      const conversationId = String(form.get("conversationId") || ""),
        customerId = String(form.get("customerId") || "");
      if (
        !/^conversation:[a-f0-9]{64}$/.test(conversationId) ||
        !(await new WhatsAppConversationRecordRepository(
          session.shop,
        ).findRecordById(conversationId))
      )
        throw Error("Conversation not found");
      const previous = await store.findRecordById<{ customerId: string }>(
        conversationId,
      );
      if (intent === "unlink") await store.deleteRecordById(conversationId);
      else {
        if (
          !/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId) ||
          form.get("verified") !== "yes"
        )
          throw Error("Verify customer identity before linking");
        const response = await admin.graphql(
          `#graphql\nquery MarketingCustomer($id:ID!){ customer(id:$id){id} }`,
          { variables: { id: customerId } },
        );
        const body = (await response.json()) as {
          errors?: unknown[];
          data?: { customer?: { id: string } };
        };
        if (
          !response.ok ||
          body.errors?.length ||
          body.data?.customer?.id !== customerId
        )
          throw Error("Customer could not be verified in this store");
        await store.saveRecord(conversationId, "link", customerId, {
          conversationId,
          customerId,
          method: "staff_verified",
          at: Date.now(),
          actor: String(
            session.onlineAccessInfo?.associated_user.id || "owner",
          ),
        });
        await store.saveRecord(
          `native:${customerId}`,
          "native-sync",
          customerId,
          {
            status: "pending",
            nonce: crypto.randomUUID(),
          },
        );
      }
      if (
        previous &&
        (intent === "unlink" || previous.customerId !== customerId)
      )
        await store.saveRecord(
          `native:${previous.customerId}`,
          "native-sync",
          previous.customerId,
          {
            status: "pending",
            nonce: crypto.randomUUID(),
          },
        );
    } else if (intent === "erase") {
      if (form.get("confirmed") !== "yes")
        throw Error("Confirm customer history erasure");
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
        throw Error("Enter a customer GID");
      await new EmailMessageHistoryLedger(
        session.shop,
      ).eraseCustomerEmailHistory(customerId);
    } else throw Error("Unknown action");
    return data({ message: "Saved." });
  } catch (error) {
    return data({ message: (error as Error).message }, { status: 400 });
  }
}
