/** WhatsApp turn telemetry, Pinterest event pull, email receipts and email delivery worker events. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { cleanTables, db, removeTestDatabase } from "../agency-setup/agency-test-environment";
import { v2Bundle } from "../email-automation/email-runtime-v2-fixtures";

const I = await import("../../apps/admin/app/features/agent-telemetry/agent-telemetry-instrumentation.server");
const T = await import("../../apps/admin/app/features/agent-telemetry/agent-telemetry.server");
const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");
const D = await import("../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server");

const shop = "alpha.myshopify.com";
const other = "beta.myshopify.com";
beforeEach(() => cleanTables());
afterAll(async () => removeTestDatabase());

describe("buildWhatsAppTurnTelemetry", () => {
  const turn = (extra: Record<string, unknown> = {}) =>
    I.buildWhatsAppTurnTelemetry({
      shop, eventId: "wamid.1", conversationId: "conv1", revision: "rev1", customer: "+1 555 010 2000",
      handlers: { unknown: "fallback_node", unsupported: "unsupported_node", after_hours: "after_hours_node" },
      previous: null, next: { status: "open", node: "menu" }, transitions: [], inbound: true,
      occurredAt: Date.UTC(2026, 10, 28), outgoing: 1, ...extra,
    } as never);
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  test("first inbound message starts a conversation", () => {
    const events = turn({ transitions: ["menu"] });
    expect(types(events)).toEqual(["message_in", "conversation_started", "node_entered"]);
    expect(events.every((e) => e.tenant === shop && e.agent === "whatsapp" && e.workflow_id === "rev1")).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
  test("choice, node entries excluding markers, fallback on handlers.unknown", () => {
    const events = turn({
      previous: { status: "open", node: "menu" },
      selection: { accepted: true, optionId: "track" },
      transitions: ["track_order", "timeout", "fallback_node"],
    });
    expect(types(events)).toEqual(["message_in", "choice_selected", "node_entered", "node_entered", "fallback_hit"]);
    expect(events.find((e) => e.type === "choice_selected")!.attrs).toMatchObject({ option: "track" });
    expect(events.filter((e) => e.type === "node_entered").map((e) => e.step_id)).toEqual(["track_order", "fallback_node"]);
  });
  test("handoff, opt-out and window expiry", () => {
    expect(types(turn({ previous: { status: "open", node: "menu" }, next: { status: "waiting_for_human", node: "after_hours_node" } }))).toContain("handoff");
    const handoff = turn({ previous: { status: "open", node: "menu" }, next: { status: "waiting_for_human", node: "after_hours_node" } }).find((e) => e.type === "handoff");
    expect(handoff!.attrs).toMatchObject({ after_hours: true });
    expect(types(turn({ previous: { status: "waiting_for_human" }, next: { status: "waiting_for_human" } }))).not.toContain("handoff");
    expect(types(turn({ previous: { status: "open", consent: { status: "opted_in" } }, next: { status: "open", consent: { status: "opted_out" } }, transitions: ["opted_out"] }))).toContain("opt_out");
    expect(types(turn({ previous: { status: "open" }, transitions: ["opted_out"] }))).toContain("opt_out");
    expect(types(turn({ inbound: false, previous: { status: "open", node: "q" }, transitions: ["expired"] }))).toEqual(["window_expired"]);
  });
  test("resolved is contained unless a human was involved", () => {
    const contained = turn({ previous: { status: "open" }, next: { status: "closed", node: "done", resolution: "answered" } }).find((e) => e.type === "resolved");
    expect(contained!.attrs).toMatchObject({ contained: true, resolution: "answered" });
    const human = turn({ previous: { status: "human_active" }, next: { status: "closed", node: "done" } }).find((e) => e.type === "resolved");
    expect(human!.attrs).toMatchObject({ contained: false });
  });
});

describe("Pinterest event pull", () => {
  test("mapPinterestAgentEvent maps known types and skips unknown ones", () => {
    expect(I.mapPinterestAgentEvent(shop, { seq: 1, event_key: "k1", event_type: "pin_published", pin_id: "pin1" })).toMatchObject({ type: "pin_published", id: "pinterest:k1", step_id: "pin1" });
    expect(I.mapPinterestAgentEvent(shop, { seq: 2, event_key: "k2", event_type: "pin_rate_limited" })!.attrs).toMatchObject({ code: "rate_limited" });
    expect(I.mapPinterestAgentEvent(shop, { seq: 3, event_key: "k3", event_type: "board_created" })).toBeNull();
    expect(I.mapPinterestAgentEvent(shop, { seq: 4, event_key: "", event_type: "pin_save" })).toBeNull();
  });
  test("stores and advances the cursor; re-emitted aggregates update value; unknown types skipped", async () => {
    const calls: number[] = [];
    const pages: Record<number, { events: any[]; next_after: number }> = {
      0: { events: [
        { seq: 1, event_key: "imp:pin1:2026-11-27", event_type: "pin_impression", value: 10, occurred_at: "2026-11-27T12:00:00Z" },
        { seq: 2, event_key: "other", event_type: "board_created" },
      ], next_after: 2 },
      2: { events: [], next_after: 2 },
      5: { events: [{ seq: 6, event_key: "imp:pin1:2026-11-27", event_type: "pin_impression", value: 25, occurred_at: "2026-11-27T12:00:00Z" }], next_after: 6 },
      6: { events: [], next_after: 6 },
    };
    const client = { events: async (after: number) => { calls.push(after); return pages[after] ?? { events: [], next_after: after }; } };
    expect(await I.pullPinterestAgentEvents(shop, client)).toEqual({ pulled: 2, recorded: 1, cursor: 2 });
    expect((await C.loadAgencyChannelSettings(shop, "telemetry")).settings.pinterestCursor).toBe(2);
    await I.pullPinterestAgentEvents(shop, client);
    expect(calls).toEqual([0, 2, 2]);
    await C.saveAgencyChannelSettings(shop, "telemetry", { settings: { pinterestCursor: 5 } });
    expect(await I.pullPinterestAgentEvents(shop, client)).toMatchObject({ pulled: 1, recorded: 1, cursor: 6 });
    const rows = await db.agentEvent.findMany({ where: { tenant: shop } });
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].attrs)).toMatchObject({ value: 25, seq: 6 });
    expect(await db.agentEvent.count({ where: { tenant: other } })).toBe(0);
  });
});

describe("email engagement telemetry", () => {
  test("joins the job by messageId for workflow, step and customer", async () => {
    await db.emailAutomationJob.create({
      data: { id: "msg_9", runId: "r", shop, customerId: "gid://shopify/Customer/9", subject: "s", workflowId: "wf_welcome", stepId: "send_2", packageRevision: "r5", triggeredAt: new Date(), dueAt: new Date(), status: "done", providerId: "prov_9" },
    });
    const at = Date.UTC(2026, 10, 28, 10);
    expect(await I.recordEmailEngagementTelemetry(shop, { id: "evt1", providerId: "prov_9", type: "clicked", at, receivedAt: at, link: "https://shop.example.com/p?amid=msg_9", messageId: "msg_9" })).toBe(true);
    expect(await I.recordEmailEngagementTelemetry(shop, { id: "evt1", providerId: "prov_9", type: "clicked", at, receivedAt: at, link: "", messageId: "msg_9" })).toBe(false);
    expect(await I.recordEmailEngagementTelemetry(shop, { id: "evt2", providerId: "prov_9", type: "sent", at, receivedAt: at, link: "", messageId: "msg_9" })).toBe(false);
    const row = await db.agentEvent.findFirst();
    expect(row).toMatchObject({ id: "email:receipt:evt1", type: "clicked", workflow_id: "wf_welcome", step_id: "send_2", package_rev: "r5", customer_ref: T.hashAgentCustomerRef(shop, "gid://shopify/Customer/9") });
    expect(JSON.parse(row!.attrs)).toEqual({ message_id: "msg_9", provider_type: "clicked", link_host: "shop.example.com" });
  });
});

describe("email delivery worker telemetry", () => {
  let now = Date.UTC(2026, 10, 28, 12, 0, 0);
  const sent: { id: string; shop: string; from: string }[] = [];
  const worker = D.createEmailSequenceDeliveryWorker({
    database: db,
    now: () => now,
    lookup: async (_s, id) => ({
      id, firstName: "Ana",
      defaultEmailAddress: { emailAddress: "a@example.com", marketingState: "SUBSCRIBED", marketingUnsubscribeUrl: "https://shop.example.com/unsub" },
      lastOrder: null,
    }) as never,
    send: async (payload, id, s) => {
      sent.push({ id, shop: s, from: payload.from });
      return `p-${id}`;
    },
  });
  const delivery = { storeName: "Store", storeUrl: "https://shop.example.com", fromName: "Bundle Sender", fromAddress: "bundle@example.com", replyTo: "", postalAddress: "1 Street", preferencesUrl: "https://shop.example.com/prefs", inactivitySeconds: 3600, timezone: "UTC", globalCapCount: 0, globalCapDays: 7, quietHoursStart: "", quietHoursEnd: "" };
  const install = (s: string) =>
    db.emailAutomationPackage.create({ data: { shop: s, payload: JSON.stringify({ ...v2Bundle("customer.login"), delivery }), revision: "r1", active: true } });
  const enroll = (s: string) =>
    D.enrollVerifiedEmailEvent({ shop: s, customerId: "gid://shopify/Customer/1", event: "customer.login", subject: "customer:1", timestamp: now, values: {} } as never);
  beforeEach(() => {
    now = Date.UTC(2026, 10, 28, 12, 0, 0);
    sent.length = 0;
  });
  test("records a sent event and uses wizard sender settings for from", async () => {
    await install(shop);
    await C.saveAgencyChannelSettings(shop, "email", { settings: { fromName: "Wizard Sender", fromAddress: "wizard@example.com" } });
    expect(await enroll(shop)).toBe(1);
    await worker(20, shop);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ shop, from: "Wizard Sender <wizard@example.com>" });
    const event = await db.agentEvent.findFirst({ where: { tenant: shop, type: "sent" } });
    expect(event).toMatchObject({ agent: "email", workflow_id: "wf", step_id: "send", package_rev: "r1" });
    expect(JSON.parse(event!.attrs)).toMatchObject({ message_id: sent[0].id });
  });
  test("work(limit, shop) only processes that shop", async () => {
    await install(shop);
    await install(other);
    await enroll(shop);
    await enroll(other);
    await worker(20, other);
    expect(sent.map((s) => s.shop)).toEqual([other]);
    expect(sent[0].from).toBe("Bundle Sender <bundle@example.com>");
    expect(await db.emailAutomationJob.count({ where: { shop, status: "pending" } })).toBe(1);
    expect(await db.agentEvent.count({ where: { tenant: shop, type: "sent" } })).toBe(0);
  });
});
