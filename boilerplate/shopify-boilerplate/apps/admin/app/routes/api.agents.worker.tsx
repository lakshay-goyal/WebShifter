import type { ActionFunctionArgs } from "react-router";
import { authorizeAgencyWorkerRequest } from "../features/agency-setup/agency-worker-authorization.server";
import {
  recordAgentEvent,
  recordWorkerHeartbeat,
  runAgentMetricsRollup,
} from "../features/agent-telemetry/agent-telemetry.server";
import { pullPinterestAgentEventsForShop } from "../features/agent-telemetry/agent-telemetry-pinterest-pull.server";
import { runMarketingHistoryRetentionAndSynchronization } from "../features/marketing-history/marketing-history-maintenance-worker.server";

/**
 * Agents dashboard maintenance. POST ?shop=<shop>&mode=rollup (nightly: AgentMetricDaily for the last store
 * days), &mode=pinterest-events (every 15 min: pull the Pinterest agent's event feed) or &mode=marketing-history
 * (every minute on premium clients: marketing-history retention, receipt replay and link cleanup, which a one-time
 * client runs inside the native email worker instead). Same scheduler secret as the email worker;
 * EMAIL_AUTOMATION_WORKER_SECRET is the env default.
 */
export async function action({ request }: ActionFunctionArgs) {
  const auth = await authorizeAgencyWorkerRequest(request, {
    secretEnv: "EMAIL_AUTOMATION_WORKER_SECRET",
    shopEnv: "EMAIL_AUTOMATION_SHOP",
    minLength: 1,
  });
  if (!auth.ok) return auth.response;
  if (!auth.shop) return new Response(null, { status: 503 });
  const shop = auth.shop;
  const mode = new URL(request.url).searchParams.get("mode") || "";
  const startedAt = Date.now();
  try {
    if (mode === "rollup") {
      const days = Number(new URL(request.url).searchParams.get("days") || 3);
      const result = await runAgentMetricsRollup(shop, { days });
      await recordWorkerHeartbeat(shop, "email", "rollup", startedAt, result);
      return Response.json(result);
    }
    if (mode === "marketing-history") {
      await runMarketingHistoryRetentionAndSynchronization(shop);
      const result = { maintained: true };
      await recordWorkerHeartbeat(shop, "email", "marketing-history", startedAt, result);
      return Response.json(result);
    }
    if (mode === "pinterest-events") {
      const result = await pullPinterestAgentEventsForShop(shop);
      await recordWorkerHeartbeat(shop, "pinterest", "events", startedAt, result);
      return Response.json(result);
    }
  } catch (error) {
    await recordAgentEvent({
      tenant: shop,
      agent: mode === "pinterest-events" ? "pinterest" : "email",
      type: "error",
      attrs: { code: `${mode}_failed`, message: String((error as Error)?.message || "").slice(0, 200) },
    });
    return Response.json({ error: `${mode} failed` }, { status: 503 });
  }
  return Response.json({ error: "Use mode=rollup, mode=pinterest-events or mode=marketing-history" }, { status: 400 });
}
