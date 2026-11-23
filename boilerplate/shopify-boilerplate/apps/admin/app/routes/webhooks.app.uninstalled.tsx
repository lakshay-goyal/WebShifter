import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { disableWhatsAppOnShopifyAppUninstall } from "../features/whatsapp-support/whatsapp-app-uninstall-and-data-erasure.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Webhook requests can trigger multiple times and after an app has already been uninstalled.
  // If this webhook already ran, the session may have been deleted previously.
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  await db.emailAutomationPackage.updateMany({
    where: { shop },
    data: { active: false },
  });
  await db.emailAutomationJob.updateMany({
    where: { shop, status: { in: ["pending", "processing"] } },
    data: { status: "cancelled" },
  });
  await disableWhatsAppOnShopifyAppUninstall(shop);

  const { disablePremiumOnUninstall } =
    await import("../features/email-agent-premium/premium-lifecycle-integration.server");
  await disablePremiumOnUninstall(shop);
  return new Response();
};
