import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const directory = mkdtempSync(join(tmpdir(), "agents-dashboard-"));
const file = join(directory, "agents.sqlite");
process.env.DATABASE_URL = `file:${file}`;
{
  const sqlite = new Database(file);
  const migrations = new URL("../../apps/admin/prisma/migrations/", import.meta.url);
  for (const folder of readdirSync(migrations).sort()) {
    if (!folder.startsWith("20")) continue;
    const sql = readFileSync(new URL(`${folder}/migration.sql`, migrations), "utf8");
    for (const statement of sql.split(";")) if (statement.trim()) sqlite.exec(statement);
  }
  sqlite.close();
}

const SHOP = "one.myshopify.com";
let graphqlQueries: string[] = [];
mock.module("../../apps/admin/app/shopify.server", () => ({
  default: {},
  authenticate: {
    admin: async () => ({
      session: {
        shop: SHOP,
        isOnline: true,
        onlineAccessInfo: { associated_user: { account_owner: true, id: 1 } },
      },
      admin: {
        graphql: async (_query: string, options?: { variables?: { query?: string } }) => {
          graphqlQueries.push(String(options?.variables?.query));
          return Response.json({ data: { customers: { nodes: [] } } });
        },
      },
    }),
    webhook: async () => ({}),
    public: {},
    flow: {},
  },
  unauthenticated: { admin: async () => ({ admin: {} }) },
  apiVersion: "2026-10",
  login: async () => null,
  registerWebhooks: async () => null,
  sessionStorage: {},
  addDocumentResponseHeaders: () => {},
}));

const telemetry = await import("../../apps/admin/app/features/agent-telemetry/agent-telemetry.server");
const queries = await import("../../apps/admin/app/features/agents-dashboard/agents-dashboard-queries.server");
const handlers = await import("../../apps/admin/app/features/agents-dashboard/agents-dashboard-request-handlers.server");
const route = await import("../../apps/admin/app/routes/app.agents");
const { saveAgencyChannelSettings } = await import(
  "../../apps/admin/app/features/agency-setup/agency-channel-settings.server"
);
const { WhatsAppConversationRecordRepository } = await import(
  "../../apps/admin/app/features/whatsapp-support/whatsapp-conversation-record-repository.server"
);
const { default: db } = await import("../../apps/admin/app/db.server");

const TZ = "America/New_York";
const NOW = Date.parse("2026-11-28T15:00:00Z"); // 10:00 in New York
const TODAY = "2026-11-28";
const at = (iso: string) => Date.parse(iso);
const T = at("2026-11-28T14:00:00Z");
const opts = { range: 30 as const, timezone: TZ, now: NOW };
const ALICE = "alice@example.com";
const ALICE_PHONE = "+1 555 123 4567";

beforeAll(async () => {
  handlers.setAgentsDashboardDependencies({ now: () => NOW });
  await saveAgencyChannelSettings(SHOP, "email", { settings: { timezone: TZ } });
  await saveAgencyChannelSettings(SHOP, "telemetry", {
    settings: { pinterestCursor: 42, pinterestPulledAt: "2026-11-28T12:00:00Z" },
  });
  const e = (input: Partial<Parameters<typeof telemetry.recordAgentEvent>[0]>) =>
    telemetry.recordAgentEvent({ tenant: SHOP, agent: "email", type: "sent", occurred_at: T, ...input } as any);

  // Email: welcome/s1 4 sent, 3 delivered, 1 bounced, 2 unique opens, 1 click, 1 unsubscribe, 1 order (50).
  for (const m of ["m1", "m2", "m3", "m4"])
    await e({ workflow_id: "welcome", step_id: "s1", customer: m === "m1" ? ALICE : `${m}@x.test`, attrs: { message_id: m } });
  for (const m of ["m1", "m2", "m3"]) await e({ type: "delivered", workflow_id: "welcome", step_id: "s1", attrs: { message_id: m } });
  await e({ type: "bounced", workflow_id: "welcome", step_id: "s1", attrs: { message_id: "m4" } });
  await e({ type: "opened", workflow_id: "welcome", step_id: "s1", attrs: { message_id: "m1" } });
  await e({ type: "opened", workflow_id: "welcome", step_id: "s1", attrs: { message_id: "m1" } });
  await e({ type: "opened", workflow_id: "welcome", step_id: "s1", attrs: { message_id: "m2" } });
  await e({ type: "clicked", workflow_id: "welcome", step_id: "s1", customer: ALICE, attrs: { message_id: "m1" } });
  await e({ type: "unsubscribed", workflow_id: "welcome", step_id: "s1", attrs: { message_id: "m3" } });
  await e({
    type: "order_attributed", id: "order_attributed:gid://shopify/Order/9", workflow_id: "welcome", step_id: "s1",
    customer: ALICE, order_id: "gid://shopify/Order/9", revenue: 50, currency: "USD", attrs: { via: "amid" },
    occurred_at: T + 60_000,
  });
  for (const m of ["n1", "n2"]) await e({ workflow_id: "welcome", step_id: "s2", attrs: { message_id: m } });
  await e({ type: "opened", workflow_id: "welcome", step_id: "s2", attrs: { message_id: "n1" } });
  // 02:00 UTC on Nov 27 is 21:00 on Nov 26 in New York.
  await e({ workflow_id: "tz", step_id: "s1", occurred_at: at("2026-11-27T02:00:00Z"), attrs: { message_id: "tz1" } });
  await e({ type: "error", attrs: { code: "provider_failed", message: "Resend 500" } });
  await e({ type: "worker_heartbeat", attrs: { mode: "deliver" }, occurred_at: T - 1000 });
  await e({ type: "worker_heartbeat", attrs: { mode: "deliver" }, occurred_at: T });

  // WhatsApp: 3 conversations, responses after 10 s and 30 s, one contained resolution of two, one handoff.
  const w = (type: string, conversation: string, offset: number, extra: Record<string, unknown> = {}) =>
    telemetry.recordAgentEvent({
      tenant: SHOP, agent: "whatsapp", type: type as any, occurred_at: T + offset * 1000,
      attrs: { conversation, ...((extra.attrs as object) || {}) }, ...(extra.step_id ? { step_id: String(extra.step_id) } : {}),
      ...(extra.customer ? { customer: String(extra.customer) } : {}),
    });
  for (const c of ["c1", "c2", "c3"]) await w("conversation_started", c, 0);
  await w("message_in", "c1", 1, { customer: ALICE_PHONE });
  await w("message_out", "c1", 10);
  await w("message_out", "c1", 12);
  await w("message_out", "c2", 30);
  await w("node_entered", "c1", 2, { step_id: "start" });
  await w("node_entered", "c1", 3, { step_id: "menu" });
  await w("node_entered", "c1", 4, { step_id: "faq" });
  await w("node_entered", "c2", 2, { step_id: "start" });
  await w("node_entered", "c2", 3, { step_id: "menu" });
  await w("node_entered", "c3", 2, { step_id: "start" });
  await w("resolved", "c1", 40, { attrs: { contained: true } });
  await w("resolved", "c2", 40, { attrs: { contained: false } });
  await w("handoff", "c2", 41);
  await w("opt_out", "c3", 50);

  // Pinterest and another customer and another shop that must never leak.
  await telemetry.recordAgentEvent({ tenant: SHOP, agent: "pinterest", type: "pin_impression", occurred_at: T, attrs: { value: 100 } });
  await telemetry.recordAgentEvent({ tenant: SHOP, agent: "pinterest", type: "error", occurred_at: T, attrs: { code: "rate_limited" } });
  await e({ workflow_id: "other", step_id: "s1", customer: "bob@example.com", attrs: { message_id: "b1" } });
  await telemetry.recordAgentEvent({ tenant: "two.myshopify.com", agent: "email", type: "sent", customer: ALICE, occurred_at: T });

  // Queue, package, WhatsApp publication.
  const job = { runId: "r", shop: SHOP, customerId: "gid://shopify/Customer/1", subject: "Hi", workflowId: "welcome", stepId: "s2", packageRevision: "pkg-7", triggeredAt: new Date(T), dueAt: new Date(T) };
  await db.emailAutomationJob.create({ data: { ...job, id: "held-1", status: "held", error: "quiet hours" } });
  await db.emailAutomationJob.create({ data: { ...job, id: "exp-1", status: "expired" } });
  await db.emailAutomationJob.create({ data: { ...job, id: "pend-1", status: "pending" } });
  await db.emailAutomationPackage.create({ data: { shop: SHOP, active: true, payload: JSON.stringify({ meta: { package_revision: "pkg-7" } }) } });
  const records = new WhatsAppConversationRecordRepository(SHOP);
  await records.saveRecord("published", "published", "", { id: "rev1" });
  await records.saveRecord("revision:rev1", "revision", "", { bundle: { meta: { package_revision: "wa-3" } } });
  await records.saveRecord("connection", "connection", "", { active: true });

  // Roll up the past days; today stays un-rolled so the dashboard must compute it live.
  await telemetry.rollupAgentMetricsForDays(SHOP, ["2026-11-25", "2026-11-26", "2026-11-27"], TZ);
});

afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

describe("agents dashboard queries", () => {
  test("store-timezone day bucketing and live today", async () => {
    expect(telemetry.zonedDayKey(at("2026-11-27T02:00:00Z"), TZ)).toBe("2026-11-26");
    const rolled = await db.agentMetricDaily.findFirst({ where: { tenant: SHOP, agent: "email", metric: "sent", day: "2026-11-26" } });
    expect(rolled?.value).toBe(1);
    const series = await queries.loadAgentMetricSeries(SHOP, 7, TZ, db, NOW);
    expect(series.days.at(-1)).toBe(TODAY);
    expect(series.liveToday).toBe(true);
    const sent = queries.seriesOf(series, "email", "sent");
    expect(sent.at(-1)).toBe(7);
    expect(sent.at(-3)).toBe(1); // 2026-11-26
    expect(sent.at(-2)).toBe(0);
  });

  test("overview: status, revisions, interactions, revenue and open errors", async () => {
    const overview = await queries.loadAgentsOverview(SHOP, opts);
    const email = overview.rows.find((r) => r.agent === "email")!;
    expect(email.status).toBe("active");
    expect(email.packageRevision).toBe("pkg-7");
    expect(email.interactions7).toBe(8);
    expect(email.interactions30).toBe(8);
    expect(email.revenue).toBe(50);
    expect(email.openErrors).toBe(3); // 1 error event + held + expired
    expect(email.lastActivityAt).toBe(new Date(T + 60_000).toISOString());
    const wa = overview.rows.find((r) => r.agent === "whatsapp")!;
    expect(wa.status).toBe("active");
    expect(wa.packageRevision).toBe("wa-3");
    expect(wa.interactions7).toBe(3);
    const pin = overview.rows.find((r) => r.agent === "pinterest")!;
    expect(pin.status).toBe("not set up");
    expect(pin.openErrors).toBe(1);
    expect(overview.currency).toBe("USD");
    expect(overview.totalRevenue).toBe(50);
  });

  test("email per-step rates, revenue and queue", async () => {
    const report = await queries.loadEmailAgentReport(SHOP, opts);
    const s1 = report.steps.find((s) => s.workflowId === "welcome" && s.stepId === "s1")!;
    expect([s1.sent, s1.delivered, s1.opened, s1.clicked, s1.unsubscribed, s1.bounced]).toEqual([4, 3, 2, 1, 1, 1]);
    expect(s1.deliveryRate).toBe(0.75);
    expect(s1.openRate).toBe(0.5);
    expect(s1.clickRate).toBe(0.25);
    expect(s1.unsubscribeRate).toBe(0.25);
    expect(s1.bounceRate).toBe(0.25);
    expect(s1.revenue).toBe(50);
    const welcome = report.workflows.find((w) => w.workflowId === "welcome")!;
    expect(welcome.sent).toBe(6);
    expect(welcome.opened).toBe(3);
    expect(welcome.openRate).toBe(0.5);
    expect(report.queueDepth).toMatchObject({ pending: 1, held: 1, expired: 1 });
    expect(report.stuckJobs.map((j) => j.id).sort()).toEqual(["exp-1", "held-1"]);
  });

  test("WhatsApp containment, handoff, first response and drop-off", async () => {
    const report = await queries.loadWhatsAppAgentReport(SHOP, opts);
    expect(report.conversations).toBe(3);
    expect(report.containmentRate).toBe(0.5);
    expect(report.handoffRate).toBeCloseTo(1 / 3);
    expect(report.medianFirstResponseMs).toBe(20_000);
    expect(report.optOuts).toBe(1);
    expect(report.messagesOut).toBe(3);
    const byNode = Object.fromEntries(report.nodes.map((n) => [n.node, n]));
    expect(byNode.start.entered).toBe(3);
    expect(byNode.menu.entered).toBe(2);
    expect(byNode.faq.entered).toBe(1);
    for (const node of ["start", "menu", "faq"]) expect(byNode[node].dropOffRate).toBeCloseTo(1 / 3);
  });

  test("Pinterest series, rate limits and health", async () => {
    const report = await queries.loadPinterestAgentReport(SHOP, opts);
    expect(report.impressions).toBe(100);
    expect(report.rateLimited).toBe(1);
    expect(report.tokenHealth).toBeNull();
    const health = await queries.loadAgentsHealth(SHOP);
    expect(health.heartbeats).toEqual([{ agent: "email", mode: "deliver", at: new Date(T).toISOString() }]);
    expect(health.errors.map((x) => x.code).sort()).toEqual(["provider_failed", "rate_limited"]);
    expect(health.pinterestCursor).toBe(42);
  });

  test("customer timeline returns only the searched customer's events plus linked orders", async () => {
    const timeline = await queries.loadCustomerTimeline(SHOP, { email: "Alice@Example.com", phone: ALICE_PHONE });
    const types = timeline.events.map((x) => `${x.agent}:${x.type}`).sort();
    expect(types).toEqual(["email:clicked", "email:order_attributed", "email:sent", "whatsapp:message_in"]);
    expect(timeline.orders.map((o) => o.orderId)).toEqual(["gid://shopify/Order/9"]);
    expect(timeline.events.every((x) => x.workflowId !== "other")).toBe(true);
    expect(timeline.events[0].occurredAt >= timeline.events.at(-1)!.occurredAt).toBe(true);
    const none = await queries.loadCustomerTimeline(SHOP, { email: "not-an-email" });
    expect(none.searched).toBe(false);
  });

  test("CSV escaping and formula guard", () => {
    expect(queries.csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(queries.csvCell("+1")).toBe("'+1");
    expect(queries.csvCell("@cmd")).toBe("'@cmd");
    expect(queries.csvCell('-2,"x"')).toBe(`"'-2,""x"""`);
    expect(queries.csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(queries.csvCell(-5)).toBe("-5");
    expect(queries.csvCell(null)).toBe("");
    expect(queries.toCsv([["a", "b"], [1, "line\nbreak"]])).toBe('a,b\r\n1,"line\nbreak"\r\n');
  });
});

describe("agents dashboard route", () => {
  const request = (path: string, init?: RequestInit) => new Request(`https://admin.test${path}`, init);
  test("loader returns data for every tab", async () => {
    graphqlQueries = [];
    const result = (await route.loader({ request: request(`/app/agents?range=7&email=${encodeURIComponent(ALICE)}`), params: {}, context: {} } as any)) as any;
    const state = result.data;
    expect(state.range).toBe(7);
    expect(state.timezone).toBe(TZ);
    expect(state.overview.rows).toHaveLength(3);
    expect(state.email.steps.length).toBeGreaterThan(0);
    expect(state.whatsapp.conversations).toBe(3);
    expect(state.timeline.events.length).toBe(3);
    expect(graphqlQueries).toEqual([`email:"${ALICE}"`]);
    expect(result.init?.headers?.["Cache-Control"]).toBe("private, no-store");
  });

  test("CSV export is an attachment with no-store caching", async () => {
    const response = (await route.loader({ request: request("/app/agents?export=csv&tab=email&range=30"), params: {}, context: {} } as any)) as Response;
    expect(response.headers.get("Content-Type")).toContain("text/csv");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; filename="agents-email-30d-2026-11-28\.csv"$/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await response.text();
    expect(body.split("\r\n")[0]).toStartWith("workflow_id,step_id,sent");
    expect(body).toContain("welcome,s1,4,3,2,1,1,1,75.0,50.0,25.0,25.0,25.0,1,50");
    const bad = await route.loader({ request: request("/app/agents?export=csv&tab=nope"), params: {}, context: {} } as any).catch((r) => r);
    expect((bad as Response).status).toBe(400);
  });

  test("re-queue action requires a same-origin POST and re-queues held and expired jobs", async () => {
    const form = new URLSearchParams([["intent", "requeue"], ["jobId", "held-1"], ["jobId", "exp-1"], ["jobId", "pend-1"]]);
    const crossOrigin = await route.action({ request: request("/app/agents", { method: "POST", body: form, headers: { origin: "https://evil.test" } }), params: {}, context: {} } as any).catch((r) => r);
    expect((crossOrigin as Response).status).toBe(403);
    const result = (await route.action({ request: request("/app/agents", { method: "POST", body: form, headers: { origin: "https://admin.test" } }), params: {}, context: {} } as any)) as any;
    expect(result.data.message).toBe("Re-queued 2 email jobs.");
    const jobs = await db.emailAutomationJob.findMany({ where: { shop: SHOP }, orderBy: { id: "asc" } });
    expect(jobs.map((j) => j.status)).toEqual(["pending", "pending", "pending"]);
  });
});
