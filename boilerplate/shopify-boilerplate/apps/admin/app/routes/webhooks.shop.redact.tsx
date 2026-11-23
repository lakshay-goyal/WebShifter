import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { eraseShopWhatsAppData } from "../features/whatsapp-support/whatsapp-app-uninstall-and-data-erasure.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  await db.session.deleteMany({ where: { shop } });

  await db.$transaction([
    db.$executeRaw`DELETE FROM MarketingRecord WHERE shop=${shop}`,
    db.$executeRaw`DELETE FROM EmailAutomationRevision WHERE shop=${shop}`,
    db.$executeRaw`DELETE FROM EmailAutomationWorkspace WHERE shop=${shop}`,
    db.emailAutomationActivity.deleteMany({ where: { shop } }),
    db.emailAutomationJob.deleteMany({ where: { shop } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop } }),
    db.emailAutomationPackage.deleteMany({ where: { shop } }),
  ]);
  await eraseShopWhatsAppData(shop);

  const { queuePremiumShopErasure } =
    await import("../features/email-agent-premium/premium-lifecycle-integration.server");
  await queuePremiumShopErasure(shop);
  return new Response(null, { status: 200 });
};
