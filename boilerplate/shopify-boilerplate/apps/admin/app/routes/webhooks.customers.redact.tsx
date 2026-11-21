import db from "../db.server";
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const customerId = `gid://shopify/Customer/${payload.customer?.id}`;
  await db.$transaction([
    db.emailAutomationActivity.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationJob.deleteMany({ where: { shop, customerId } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop, customerId } }),
  ]);

  return new Response(null, { status: 200 });
};
