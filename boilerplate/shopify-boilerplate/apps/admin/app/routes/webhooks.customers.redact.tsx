import { MarketingHistoryRecordRepository } from "../features/marketing-history/marketing-history-record-repository.server";
import { WhatsAppConversationRecordRepository } from "../features/whatsapp-support/whatsapp-conversation-record-repository.server";
import { eraseWhatsAppConversationAndHistory } from "../features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server";
import { EmailMessageHistoryLedger } from "../features/marketing-history/email-message-history-ledger.server";
import db from "../db.server";
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const customerId = `gid://shopify/Customer/${payload.customer?.id}`;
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
  await new EmailMessageHistoryLedger(shop).eraseCustomerEmailHistory(
    customerId,
  );
  await db.$transaction([
    db.emailAutomationActivity.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationJob.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop, customerId } }),
  ]);

  const { queuePremiumCustomerErasure } =
    await import("../features/email-agent-premium/premium-lifecycle-integration.server");
  await queuePremiumCustomerErasure(shop, customerId);
  return new Response(null, { status: 200 });
};
