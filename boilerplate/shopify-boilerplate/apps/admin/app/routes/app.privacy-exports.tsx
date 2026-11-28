/** Store-owner-only list and JSON download of customers/data_request exports. */
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useLocation } from "react-router";
import { authenticate } from "../shopify.server";
import {
  listCustomerDataExports,
  readCustomerDataExport,
} from "../features/privacy/customer-data-request-export.server";
import { DashboardPage, DashboardSection } from "../features/plugin-dashboard/DashboardLayout";

const PRIVATE = { "Cache-Control": "private, no-store" };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  if (!session.isOnline || !session.onlineAccessInfo?.associated_user?.account_owner)
    throw new Response("Only the store owner can open customer data exports", {
      status: 403,
      headers: PRIVATE,
    });
  const download = new URL(request.url).searchParams.get("download");
  if (download) {
    const report = await readCustomerDataExport(session.shop, download);
    if (!report) throw new Response("Export not found", { status: 404, headers: PRIVATE });
    const name = download.replace(/[^\w-]/g, "_");
    return new Response(JSON.stringify(report, null, 2), {
      headers: {
        ...PRIVATE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.json"`,
      },
    });
  }
  return Response.json(
    { exports: await listCustomerDataExports(session.shop) },
    { headers: PRIVATE },
  );
};

export const headers: HeadersFunction = () => PRIVATE;

type LoaderData = {
  exports: Awaited<ReturnType<typeof listCustomerDataExports>>;
};

export default function PrivacyExportsPage() {
  const { exports } = useLoaderData() as LoaderData;
  const { search } = useLocation();
  // Keep the embedded-app query (shop, host, id_token) so the download request authenticates.
  const downloadHref = (id: string) => {
    const params = new URLSearchParams(search);
    params.set("download", id);
    return `/app/privacy-exports?${params}`;
  };
  return (
    <DashboardPage
      heading="Customer data requests"
      description="Exports Shopify asked for on a customer's behalf (customers/data_request). Download the JSON and send it to the customer through your privacy process."
    >
      <DashboardSection heading={`${exports.length} export${exports.length === 1 ? "" : "s"}`}>
        {exports.length === 0 ? (
          <p>No data requests have been received.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Requested</th>
                <th scope="col">Customer</th>
                <th scope="col">Contents</th>
                <th scope="col">Download</th>
              </tr>
            </thead>
            <tbody>
              {exports.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.requestedAt).toLocaleString()}</td>
                  <td>{item.customerId}</td>
                  <td>
                    {item.counts
                      ? `${item.counts.emailMessages} emails, ${item.counts.whatsappConversations} conversations, ${item.counts.agentEvents} agent events`
                      : "—"}
                  </td>
                  <td>
                    <a href={downloadHref(item.id)} download>
                      JSON
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </DashboardSection>
    </DashboardPage>
  );
}
