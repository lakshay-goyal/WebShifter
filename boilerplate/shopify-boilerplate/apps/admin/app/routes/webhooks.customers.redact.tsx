import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  // Delete or anonymize any customer data this app persists for the shop.
  // The template only stores shop sessions, so there is nothing to redact here.
  console.log(`Received ${topic} webhook for ${shop}`, JSON.stringify(payload));

  return new Response(null, { status: 200 });
};
