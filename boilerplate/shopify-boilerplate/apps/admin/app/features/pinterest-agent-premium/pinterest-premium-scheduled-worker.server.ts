/** An external scheduler may call this authenticated boundary only after merchant opt-in. */
import { randomUUID } from "node:crypto";
import {
  PinterestConnectionFactory,
  PinterestAgentApiClient,
  verifyPinterestBearerToken,
} from "../pinterest-engine/pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "../pinterest-engine/pinterest-workspace-repository.server";
export async function runPinterestPremiumScheduledWorker({
  request,
}: {
  request: Request;
}) {
  if (request.method !== "POST")
    throw new Response("POST required", { status: 405 });
  const shop = new URL(request.url).searchParams.get("shop") || "";
  let connection;
  try {
    connection = new PinterestConnectionFactory().require(shop, "premium");
  } catch {
    throw new Response("Forbidden", { status: 403 });
  }
  if (!verifyPinterestBearerToken(request, connection.workerToken))
    throw new Response("Forbidden", { status: 403 });
  const workspace = new PinterestWorkspaceRepository(shop);
  const settings = await workspace.settings("premium");
  if (!settings.enabled || !settings.automaticReviews)
    throw new Response("Scheduler disabled", { status: 403 });
  const api = new PinterestAgentApiClient(connection);
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const results = [];
  for (const cadence of [
    "daily",
    ...(now.getUTCDay() === 1 ? ["weekly"] : []),
    ...(now.getUTCDate() === 1 ? ["monthly"] : []),
  ]) {
    results.push(
      await api.command(
        "review",
        { actor: "shopify-scheduler", cadence },
        `scheduled_${cadence}_${day}`,
      ),
    );
  }
  results.push(
    await api.command(
      "worker",
      { actor: "shopify-scheduler", limit: 20 },
      randomUUID(),
    ),
  );
  await workspace.cache("premium", await api.dashboard());
  return Response.json(
    { results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
