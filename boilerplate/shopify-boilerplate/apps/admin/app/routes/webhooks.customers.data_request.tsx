import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  // Shopify requires a response even when no customer data is stored by the app.
  // If this app stores customer data, locate it by the identifiers in `payload`
  // and return it through the merchant's privacy process.
  console.log(`Received ${topic} webhook for ${shop}`, JSON.stringify(payload));

  return new Response(null, { status: 200 });
};
