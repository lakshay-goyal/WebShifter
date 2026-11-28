/**
 * /app/agents: one read-only dashboard over every agent's telemetry, plus re-queueing held/expired email jobs.
 * Access is the marketing dashboard rule (store owner or a granted staff member); the re-queue action also
 * requires a same-origin form POST. CSV export is a GET on the same route (?export=csv&tab=...&range=N).
 */
import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import db from "../../db.server";
import { authenticate } from "../../shopify.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import { getAgentReportingTimezone } from "../agent-telemetry/agent-telemetry.server";
import { requeueEmailAutomationJobs } from "../email-marketing/email-sequence-enrollment-and-delivery.server";
import {
  AGENTS_DASHBOARD_CSV_TABS,
  buildAgentsDashboardCsvRows,
  loadAgentsHealth,
  loadAgentsOverview,
  loadCustomerTimeline,
  loadEmailAgentReport,
  loadPinterestAgentReport,
  loadWhatsAppAgentReport,
  normalizeAgentsDashboardRange,
  toCsv,
  type AdminGraphql,
  type AgentsDashboardCsvTab,
  type AgentsDashboardDatabase,
} from "./agents-dashboard-queries.server";

export type AgentsDashboardDependencies = { database?: AgentsDashboardDatabase; now?: () => number };
let dependencies: AgentsDashboardDependencies = {};
/** Tests only: inject a database or clock. */
export function setAgentsDashboardDependencies(next: AgentsDashboardDependencies) {
  dependencies = next;
}

function timelineIdentifiers(url: URL) {
  return {
    email: url.searchParams.get("email"),
    phone: url.searchParams.get("phone"),
    customerId: url.searchParams.get("customer"),
  };
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { session, admin } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const shop = session.shop;
  const database = dependencies.database ?? db;
  const now = dependencies.now?.() ?? Date.now();
  const url = new URL(request.url);
  const range = normalizeAgentsDashboardRange(url.searchParams.get("range"));
  const timezone = await getAgentReportingTimezone(shop, database);
  const options = { range, timezone, database, now };
  const graphql = (admin as AdminGraphql | undefined) ?? null;

  if (url.searchParams.get("export") === "csv") {
    const tab = url.searchParams.get("tab") as AgentsDashboardCsvTab;
    if (!AGENTS_DASHBOARD_CSV_TABS.includes(tab)) throw new Response("Unknown export tab", { status: 400 });
    const rows = await buildAgentsDashboardCsvRows(shop, tab, {
      ...options,
      identifiers: timelineIdentifiers(url),
      admin: graphql,
    });
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(now));
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="agents-${tab}-${range}d-${day}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const identifiers = timelineIdentifiers(url);
  const [overview, email, whatsapp, pinterest, timeline, health] = await Promise.all([
    loadAgentsOverview(shop, options),
    loadEmailAgentReport(shop, options),
    loadWhatsAppAgentReport(shop, options),
    loadPinterestAgentReport(shop, options),
    loadCustomerTimeline(shop, identifiers, { database, admin: graphql }),
    loadAgentsHealth(shop, { database }),
  ]);
  return data(
    {
      shop,
      timezone,
      range,
      generatedAt: new Date(now).toISOString(),
      overview,
      email,
      whatsapp,
      pinterest,
      timeline: {
        ...timeline,
        query: {
          email: identifiers.email ?? "",
          phone: identifiers.phone ?? "",
          customer: identifiers.customerId ?? "",
        },
      },
      health,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  const form = await request.formData();
  if (form.get("intent") !== "requeue")
    return data({ ok: false, message: "Unknown action." }, { status: 400 });
  const ids = form
    .getAll("jobId")
    .map(String)
    .filter((id) => id && id.length <= 191)
    .slice(0, 200);
  if (!ids.length) return data({ ok: false, message: "Select at least one job to re-queue." }, { status: 400 });
  const count = await requeueEmailAutomationJobs(
    session.shop,
    ids,
    (dependencies.database ?? db) as typeof db,
    dependencies.now?.() ?? Date.now(),
  );
  return data({ ok: true, message: `Re-queued ${count} email job${count === 1 ? "" : "s"}.` });
}
