/** Email delivery worker telemetry (one-time native email sequences). */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { cleanTables, db, removeTestDatabase } from "../agency-setup/agency-test-environment";
import { v2Bundle } from "./email-runtime-v2-fixtures";

const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");
const D = await import("../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server");

const shop = "alpha.myshopify.com";
const other = "beta.myshopify.com";
beforeEach(() => cleanTables());
afterAll(async () => removeTestDatabase());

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
