import type { ActionFunctionArgs } from "react-router";
import { PremiumApplicationFactory } from "../features/email-agent-premium/premium-application-factory.server";
import { verifyPremiumBearerToken } from "../features/email-agent-premium/premium-connection-and-api-client.server";
export async function action({ request }: ActionFunctionArgs) {
  try {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const shop = new URL(request.url).searchParams.get("shop") || "",
      app = new PremiumApplicationFactory().create(shop);
    if (!verifyPremiumBearerToken(request, app.connection.workerToken))
      return new Response(null, { status: 401 });
    return Response.json(await app.jobs.tick(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Premium background job unavailable", { status: 503 });
  }
}
