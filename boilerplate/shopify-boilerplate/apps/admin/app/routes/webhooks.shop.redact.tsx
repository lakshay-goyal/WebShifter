import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  await db.session.deleteMany({ where: { shop } });

  await db.$transaction([
    db.emailAutomationActivity.deleteMany({ where: { shop } }),
    db.emailAutomationJob.deleteMany({ where: { shop } }),
    db.emailAutomationSuppression.deleteMany({ where: { shop } }),
    db.emailAutomationPackage.deleteMany({ where: { shop } }),
  ]);

  return new Response(null, { status: 200 });
};
