/** agent_event recording, store-timezone days, rollups and order attribution. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { cleanTables, db, removeTestDatabase } from "../agency-setup/agency-test-environment";

const T = await import("../../apps/admin/app/features/agent-telemetry/agent-telemetry.server");
const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");

const shop = "alpha.myshopify.com";
const other = "beta.myshopify.com";
const now = Date.UTC(2026, 10, 28, 12, 0, 0);

beforeEach(() => cleanTables());
afterAll(async () => removeTestDatabase());

describe("recordAgentEvent", () => {
  test("dedupes by tenant and id; the same id in another tenant is separate", async () => {
    expect(await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "m1" })).toBe(true);
    expect(await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "m1" })).toBe(false);
    expect(await T.recordAgentEvent({ tenant: other, agent: "email", type: "sent", id: "m1" })).toBe(true);
    expect(await db.agentEvent.count()).toBe(2);
  });
  test("never throws on invalid input or a missing table", async () => {
    expect(await T.recordAgentEvent({ tenant: shop, agent: "email", type: "bogus" as never })).toBe(false);
    expect(await T.recordAgentEvent({ tenant: shop, agent: "sms" as never, type: "sent" })).toBe(false);
    expect(await T.recordAgentEvent({ tenant: "", agent: "email", type: "sent" })).toBe(false);
    expect(await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", occurred_at: "not a date" })).toBe(false);
    const broken = { agentEvent: { create: async () => { throw new Error("no such table: AgentEvent"); } } };
    expect(await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent" }, { database: broken as never })).toBe(false);
  });
  test("hashes the customer identifier; no raw email is stored", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "clicked", id: "c1", customer: "  Ana@Example.com " });
    const row = await db.agentEvent.findFirst();
    expect(row!.customer_ref).toBe(T.hashAgentCustomerRef(shop, "ana@example.com"));
    expect(row!.customer_ref).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(row)).not.toContain("example.com");
    expect(T.hashAgentCustomerRef(shop, "x@y.z")).not.toBe(T.hashAgentCustomerRef(other, "x@y.z"));
    expect(T.normalizeAgentCustomerIdentifier("+1 (555) 010-2000")).toBe("15550102000");
  });
  test("attrs over 4KB are truncated; currency is upper-cased", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "big", currency: "usd", attrs: { blob: "x".repeat(5000) } });
    const row = await db.agentEvent.findFirst();
    expect(JSON.parse(row!.attrs)).toEqual({ truncated: true });
    expect(row!.currency).toBe("USD");
  });
  test("upsert updates an existing event", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "pinterest", type: "pin_impression", id: "agg", attrs: { value: 1 } }, { upsert: true });
    await T.recordAgentEvent({ tenant: shop, agent: "pinterest", type: "pin_impression", id: "agg", attrs: { value: 9 } }, { upsert: true });
    const rows = await db.agentEvent.findMany();
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].attrs).value).toBe(9);
  });
});

describe("store-timezone days", () => {
  test("zonedDayKey uses the store timezone", () => {
    expect(T.zonedDayKey(Date.UTC(2026, 10, 28, 3, 0), "America/New_York")).toBe("2026-11-27");
    expect(T.zonedDayKey(Date.UTC(2026, 10, 28, 3, 0), "UTC")).toBe("2026-11-28");
    expect(T.zonedDayKey(Date.UTC(2026, 10, 28, 3, 0), "Not/AZone")).toBe("2026-11-28");
  });
  test("zonedDayBounds: a normal day is 24h; the spring-forward day in New York is 23h", () => {
    const [s, e] = T.zonedDayBounds("2026-11-28", "America/New_York");
    expect(new Date(s).toISOString()).toBe("2026-11-28T05:00:00.000Z");
    expect(e - s).toBe(24 * 3600_000);
    const [ds, de] = T.zonedDayBounds("2026-03-08", "America/New_York");
    expect(new Date(ds).toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(new Date(de).toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(de - ds).toBe(23 * 3600_000);
    const [fs, fe] = T.zonedDayBounds("2026-11-01", "America/New_York");
    expect(fe - fs).toBe(25 * 3600_000);
  });
  test("recentZonedDays ends today in the store timezone", () => {
    expect(T.recentZonedDays(3, "America/New_York", Date.UTC(2026, 10, 28, 3, 0))).toEqual(["2026-11-25", "2026-11-26", "2026-11-27"]);
  });
});

describe("rollups", () => {
  test("computeDailyAgentMetrics maps types to metric names", () => {
    const r = (agent: string, type: string, extra: Record<string, unknown> = {}) => ({ agent, type, step_id: null, workflow_id: null, customer_ref: null, revenue: null, attrs: "{}", ...extra });
    const metrics = T.computeDailyAgentMetrics([
      r("email", "sent"), r("email", "sent"),
      r("email", "opened", { attrs: JSON.stringify({ message_id: "m1" }) }),
      r("email", "opened", { attrs: JSON.stringify({ message_id: "m1" }) }),
      r("email", "clicked", { attrs: JSON.stringify({ message_id: "m2" }) }),
      r("email", "order_attributed", { revenue: 12.5 }),
      r("whatsapp", "conversation_started"), r("whatsapp", "resolved", { attrs: JSON.stringify({ contained: true }) }),
      r("whatsapp", "resolved", { attrs: JSON.stringify({ contained: false }) }),
      r("pinterest", "pin_impression", { attrs: JSON.stringify({ value: 40 }) }),
      r("pinterest", "error", { attrs: JSON.stringify({ code: "rate_limited" }) }),
    ]);
    expect(metrics.email).toEqual({ sent: 2, opened_unique: 1, clicked_unique: 1, revenue: 12.5 });
    expect(metrics.whatsapp).toEqual({ conversations: 1, contained: 1 });
    expect(metrics.pinterest).toEqual({ impressions: 40, errors: 1, rate_limited: 1 });
  });
  test("rollupAgentMetricsForDays buckets by store day and is idempotent", async () => {
    await C.saveAgencyChannelSettings(shop, "email", { settings: { timezone: "America/New_York" } });
    // 03:00Z on the 28th is the 27th in New York.
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "a", occurred_at: Date.UTC(2026, 10, 28, 3) });
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "b", occurred_at: Date.UTC(2026, 10, 28, 6) });
    await T.recordAgentEvent({ tenant: other, agent: "email", type: "sent", id: "c", occurred_at: Date.UTC(2026, 10, 28, 6) });
    const tz = await T.getAgentReportingTimezone(shop);
    expect(tz).toBe("America/New_York");
    await T.rollupAgentMetricsForDays(shop, ["2026-11-27", "2026-11-28"], tz);
    await T.rollupAgentMetricsForDays(shop, ["2026-11-27", "2026-11-28"], tz);
    const rows = await db.agentMetricDaily.findMany({ where: { tenant: shop }, orderBy: { day: "asc" } });
    expect(rows.map((r) => [r.day, r.metric, r.value])).toEqual([["2026-11-27", "sent", 1], ["2026-11-28", "sent", 1]]);
  });
  test("runAgentMetricsRollup is idempotent, prunes heartbeats older than 30 days and records lastRollupAt", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "worker_heartbeat", id: "old", occurred_at: now - 31 * 86_400_000 });
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "worker_heartbeat", id: "new", occurred_at: now - 3600_000 });
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: "s", occurred_at: now - 3600_000 });
    const first = await T.runAgentMetricsRollup(shop, { now });
    expect(first).toMatchObject({ days: 3, prunedHeartbeats: 1, timezone: "UTC" });
    const second = await T.runAgentMetricsRollup(shop, { now });
    expect(second.prunedHeartbeats).toBe(0);
    expect(second.metrics).toBe(first.metrics);
    const rows = await db.agentMetricDaily.findMany({ where: { tenant: shop, day: "2026-11-28" } });
    expect(Object.fromEntries(rows.map((r) => [r.metric, r.value]))).toEqual({ sent: 1, heartbeats: 1 });
    expect(await db.agentEvent.findFirst({ where: { id: "old" } })).toBeNull();
    expect((await C.loadAgencyChannelSettings(shop, "telemetry")).settings.lastRollupAt).toBe(new Date(now).toISOString());
  });
});

describe("attributeShopifyOrderToAgents", () => {
  const job = (id: string, sentAt: number) =>
    db.emailAutomationJob.create({
      data: { id, runId: "run", shop, customerId: "gid://shopify/Customer/7", subject: "s", workflowId: "wf_cart", stepId: "send_1", packageRevision: "r3", triggeredAt: new Date(sentAt), dueAt: new Date(sentAt), status: "done", sendStartedAt: new Date(sentAt), providerId: "p" },
    });
  const order = (extra: Record<string, unknown> = {}) => ({ id: 1001, created_at: new Date(now).toISOString(), total_price: "49.90", currency: "usd", ...extra });
  test("amid in landing_site credits the email job's workflow and step", async () => {
    await job("msg_1", now - 86_400_000);
    const result = await T.attributeShopifyOrderToAgents(shop, order({ landing_site: "/products/mug?utm_source=agency&amid=msg_1" }));
    expect(result).toEqual({ attributed: true, agent: "email", via: "amid" });
    const row = await db.agentEvent.findFirst({ where: { type: "order_attributed" } });
    expect(row).toMatchObject({ agent: "email", workflow_id: "wf_cart", step_id: "send_1", package_rev: "r3", order_id: "gid://shopify/Order/1001", revenue: 49.9, currency: "USD" });
    expect(row!.customer_ref).toBe(T.hashAgentCustomerRef(shop, "gid://shopify/Customer/7"));
  });
  test("an amid note attribute also attributes; a duplicate order yields one row", async () => {
    await job("msg_2", now - 3600_000);
    const o = order({ note_attributes: [{ name: "amid", value: "msg_2" }] });
    expect((await T.attributeShopifyOrderToAgents(shop, o)).via).toBe("amid");
    expect((await T.attributeShopifyOrderToAgents(shop, o)).attributed).toBe(false);
    expect(await db.agentEvent.count({ where: { type: "order_attributed" } })).toBe(1);
  });
  test("last touch by the customer within 7 days credits WhatsApp", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "email", type: "clicked", id: "older", customer: "ana@example.com", occurred_at: now - 3 * 86_400_000 });
    await T.recordAgentEvent({ tenant: shop, agent: "whatsapp", type: "message_in", id: "wa", workflow_id: "wa_rev", customer: "gid://shopify/Customer/7", occurred_at: now - 86_400_000 });
    const result = await T.attributeShopifyOrderToAgents(shop, order({ email: "ana@example.com", customer: { id: 7, email: "Ana@example.com" } }));
    expect(result).toEqual({ attributed: true, agent: "whatsapp", via: "last_touch" });
    const row = await db.agentEvent.findFirst({ where: { type: "order_attributed" } });
    expect(row).toMatchObject({ agent: "whatsapp", workflow_id: "wa_rev" });
    expect(JSON.parse(row!.attrs)).toMatchObject({ via: "last_touch", touch_type: "message_in", touch_id: "wa" });
  });
  test("touches older than 7 days, unknown amid or another tenant's touch attribute nothing", async () => {
    await T.recordAgentEvent({ tenant: shop, agent: "whatsapp", type: "message_in", id: "old", customer: "ana@example.com", occurred_at: now - 8 * 86_400_000 });
    await T.recordAgentEvent({ tenant: other, agent: "whatsapp", type: "message_in", id: "x", customer: "ana@example.com", occurred_at: now - 3600_000 });
    await job("msg_old", now - 9 * 86_400_000);
    expect(await T.attributeShopifyOrderToAgents(shop, order({ email: "ana@example.com", landing_site: "/?amid=msg_old" }))).toEqual({ attributed: false });
    expect(await T.attributeShopifyOrderToAgents(shop, order({ landing_site: "/?amid=nope" }))).toEqual({ attributed: false });
    expect(await T.attributeShopifyOrderToAgents(shop, { total_price: "1" })).toEqual({ attributed: false });
    expect(await db.agentEvent.count({ where: { type: "order_attributed" } })).toBe(0);
  });
  test("readAgentMessageIdFromOrder handles absolute URLs and rejects odd ids", () => {
    expect(T.readAgentMessageIdFromOrder({ landing_site: "https://shop.example.com/p?amid=abc-1" })).toBe("abc-1");
    expect(T.readAgentMessageIdFromOrder({ landing_site: "/p?amid=<script>" })).toBe("");
    expect(T.agentCustomerRefsFor(shop, ["a@example.com", "a@example.com", null, " "])).toHaveLength(1);
  });
});
