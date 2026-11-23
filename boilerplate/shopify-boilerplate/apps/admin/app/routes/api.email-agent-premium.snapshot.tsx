import type { LoaderFunctionArgs } from "react-router";
import { PremiumApplicationFactory } from "../features/email-agent-premium/premium-application-factory.server";
import { verifyPremiumBearerToken } from "../features/email-agent-premium/premium-connection-and-api-client.server";
export async function loader({ request }: LoaderFunctionArgs) {
  try {
    const shop = new URL(request.url).searchParams.get("shop") || "",
      app = new PremiumApplicationFactory().create(shop);
    if (!verifyPremiumBearerToken(request, app.connection.snapshotToken))
      return new Response(null, { status: 401 });
    if (!(await app.workspace.settings()).enabled)
      return new Response(null, { status: 404 });
    return Response.json(await app.feed.collect(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response("Premium source unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
