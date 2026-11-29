import { MarketingHistoryRecordRepository } from "../features/marketing-history/marketing-history-record-repository.server";
import { WhatsAppConversationRecordRepository } from "../features/whatsapp-engine/whatsapp-conversation-record-repository.server";
import { eraseWhatsAppConversationAndHistory } from "../features/whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";
import { EmailMessageHistoryLedger } from "../features/marketing-history/email-message-history-ledger.server";
import { agentCustomerRefsFor } from "../features/agent-telemetry/agent-telemetry.server";
import {
  customerGidFrom,
  eraseCustomerDataExports,
  findCustomerWhatsAppConversations,
} from "../features/privacy/customer-data-request-export.server";
import { runOptionalPluginLifecycleHook } from "../lib/optional-plugin-hooks.server";
import db from "../db.server";
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const customerId =
    customerGidFrom(payload.customer?.id) ?? `gid://shopify/Customer/${payload.customer?.id}`;
  const email: string | null = payload.customer?.email ?? null;
  const phone: string | null = payload.customer?.phone ?? null;
  for (;;) {
    const links = await new MarketingHistoryRecordRepository(shop).listRecords(
      "link",
      customerId,
      1000,
    );
    if (!links.length) break;
    for (const link of links)
      await eraseWhatsAppConversationAndHistory(
        new WhatsAppConversationRecordRepository(shop),
        link.id,
      );
  }
  // Conversations never linked to a customer account still belong to them when the phone matches.
  const { unlinkedIds } = await findCustomerWhatsAppConversations(shop, customerId, phone);
  for (const id of unlinkedIds)
    await eraseWhatsAppConversationAndHistory(new WhatsAppConversationRecordRepository(shop), id);

  await new EmailMessageHistoryLedger(shop).eraseCustomerEmailHistory(
    customerId,
  );
  await eraseCustomerDataExports(shop, customerId);
  const refs = agentCustomerRefsFor(shop, [customerId, email, phone]);
  await db.$transaction([
    db.emailAutomationActivity.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationJob.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationBackInStockSubscription.deleteMany({ where: { shop, customerId } }),
    db.agentEvent.deleteMany({ where: { tenant: shop, customer_ref: { in: refs } } }),
  ]);

  await runOptionalPluginLifecycleHook("queuePremiumCustomerErasure", shop, customerId);
  console.log(
    `Customer redaction for ${shop}: ${unlinkedIds.length} unlinked conversation(s) matched by phone`,
  );
  return new Response(null, { status: 200 });
};
