import { MarketingStore } from "../lib/marketing-store.server";
import { WhatsAppStore } from "../lib/whatsapp/store.server";
import { eraseConversation } from "../lib/whatsapp/service.server";
import { EmailLedger } from "../lib/marketing.server";
import db from "../db.server";
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const customerId = `gid://shopify/Customer/${payload.customer?.id}`;
  for(;;){const links=await new MarketingStore(shop).list("link",customerId,1000);if(!links.length)break;for(const link of links)await eraseConversation(new WhatsAppStore(shop),link.id);}
  await new EmailLedger(shop).eraseCustomer(customerId);
  await db.$transaction([
    db.emailAutomationActivity.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationJob.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop, customerId } }),
  ]);

  return new Response(null, { status: 200 });
};
