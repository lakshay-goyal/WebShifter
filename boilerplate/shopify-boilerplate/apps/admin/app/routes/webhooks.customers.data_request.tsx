import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  assembleCustomerDataExport,
  customerGidFrom,
  persistCustomerDataExport,
} from "../features/privacy/customer-data-request-export.server";

/**
 * customers/data_request: assemble everything this app stores about the customer and keep it as a
 * privacy-export record the store owner downloads from /app/privacy-exports and sends to the customer.
 * Logs carry counts only, never the customer's identifiers or content.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const customer = (payload as any)?.customer ?? {};
  if (!customerGidFrom(customer.id)) {
    console.log(`Data request for ${shop} had no customer id; nothing to export`);
    return new Response(null, { status: 200 });
  }
  const requestId = String((payload as any)?.data_request?.id ?? "").replace(/[^\w-]/g, "");
  const report = await assembleCustomerDataExport(
    shop,
    {
      customerId: customer.id,
      email: customer.email,
      phone: customer.phone,
      ordersRequested: (payload as any)?.orders_requested ?? [],
    },
    { requestId: requestId || undefined },
  );
  await persistCustomerDataExport(shop, report);
  console.log(`Data request export stored for ${shop}: ${JSON.stringify(report.counts)}`);
  return new Response(null, { status: 200 });
};
