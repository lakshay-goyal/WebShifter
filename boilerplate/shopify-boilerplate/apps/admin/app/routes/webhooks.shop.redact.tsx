import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { eraseShopWhatsAppData } from "../features/whatsapp-support/whatsapp-app-uninstall-and-data-erasure.server";
import { deleteAgencyShopSettings } from "../features/agency-setup/agency-channel-settings.server";
import { runOptionalPluginLifecycleHook } from "../lib/optional-plugin-hooks.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  await db.session.deleteMany({ where: { shop } });

  // MarketingRecord holds the email ledger, WhatsApp links, privacy exports and every cached Pinterest
  // workspace/dashboard record (pinterest:*), so the wholesale delete covers them. Pinterest connection
  // settings and secrets live in AgencyChannelSettings and are removed with the other channel settings.
  await db.$transaction([
    db.$executeRaw`DELETE FROM MarketingRecord WHERE shop=${shop}`,
    db.$executeRaw`DELETE FROM EmailAutomationRevision WHERE shop=${shop}`,
    db.$executeRaw`DELETE FROM EmailAutomationWorkspace WHERE shop=${shop}`,
    db.emailAutomationActivity.deleteMany({ where: { shop } }),
    db.emailAutomationJob.deleteMany({ where: { shop } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop } }),
    db.emailAutomationPackage.deleteMany({ where: { shop } }),
    db.emailAutomationPackageRevision.deleteMany({ where: { shop } }),
    db.emailAutomationWebhookReceipt.deleteMany({ where: { shop } }),
    db.emailAutomationBackInStockSubscription.deleteMany({ where: { shop } }),
    db.emailAutomationInventoryLevel.deleteMany({ where: { shop } }),
    db.agentEvent.deleteMany({ where: { tenant: shop } }),
    db.agentMetricDaily.deleteMany({ where: { tenant: shop } }),
  ]);
  await deleteAgencyShopSettings(shop);
  await eraseShopWhatsAppData(shop);

  await runOptionalPluginLifecycleHook("queuePremiumShopErasure", shop);
  return new Response(null, { status: 200 });
};
