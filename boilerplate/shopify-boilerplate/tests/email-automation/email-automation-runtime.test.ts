import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { fixture } from "./email-automation-package.test";
const dir = mkdtempSync(join(tmpdir(), "agency-email-test-"));
process.env.DATABASE_URL = `file:${join(dir, "queue.db")}`;
process.env.EMAIL_AUTOMATION_SHOP = "test.myshopify.com";
process.env.EMAIL_AUTOMATION_BRIDGE_SECRET = "test-bridge-only";
process.env.EMAIL_AUTOMATION_WORKER_SECRET = "test-worker-only";
process.env.EMAIL_AUTOMATION_FROM = "Store <sender@example.test>";
process.env.EMAIL_AUTOMATION_STORE_NAME = "Test store";
process.env.EMAIL_AUTOMATION_POSTAL_ADDRESS = "Test address";
process.env.EMAIL_AUTOMATION_PREFERENCES_URL = "https://example.test/preferences";
mock.module("../../apps/admin/app/shopify.server", () => ({ unauthenticated: { admin: () => { throw new Error("Unexpected network lookup"); } } }));
const { default: db } = await import("../../apps/admin/app/db.server");
const { createAutomationWorker, enterAutomation, eventIsValid } = await import("../../apps/admin/app/lib/email-automation.server");
const { action: eventAction } = await import("../../apps/admin/app/routes/api.email-automation.event");
const { action: workerAction } = await import("../../apps/admin/app/routes/api.email-automation.worker");
const sql = ["20261121000000_email_automation", "20261121010000_email_automation_runtime"].map((name) => readFileSync(new URL(`../../apps/admin/prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8")).join("\n");
for (const statement of sql.split(";").filter((s) => s.trim())) await db.$executeRawUnsafe(statement);
const customerId = "gid://shopify/Customer/1";
let now = Date.now(); let subscribed = true; let converted = false; let sends: string[] = []; let fail = false;
const worker = createAutomationWorker({ database: db, now: () => now,
  lookup: async () => ({ id: customerId, firstName: "Buyer", defaultEmailAddress: { emailAddress: "buyer@example.test", marketingState: subscribed ? "SUBSCRIBED" : "UNSUBSCRIBED", marketingUnsubscribeUrl: "https://example.test/unsubscribe" }, lastOrder: converted ? { createdAt: new Date(now).toISOString() } : null }),
  send: async (_payload, id) => { sends.push(id); if (fail) throw new Error("Temporary provider failure"); return "provider-id"; },
});
const event = (type = "customer.login"): import("../../apps/admin/app/lib/email-automation.server").AutomationEvent => ({ shop: "test.myshopify.com", customerId, event: type, subject: type === "customer.login" ? "customer:1" : "cart:1:activity1", timestamp: Date.now(), values: type === "cart.updated" ? { "cart.id": "activity1", "cart.line_items_count": "1" } : {} });
async function install(type = "customer.login") { await db.emailAutomationPackage.create({ data: { shop: "test.myshopify.com", payload: JSON.stringify(fixture(type)), active: true, revision: "revision-1" } }); }
async function drain() { await worker(); await worker(); }
beforeEach(async () => { await db.emailAutomationActivity.deleteMany(); await db.emailAutomationJob.deleteMany(); await db.emailAutomationPackage.deleteMany(); await db.emailAutomationSuppression.deleteMany(); now = Date.now(); sends = []; subscribed = true; converted = false; fail = false; });
afterAll(async () => { await db.$disconnect(); rmSync(dir, { recursive: true, force: true }); });
describe("authenticated events and durable execution", () => {
  test("ignores anonymous and mismatched customer identities", async () => { await install(); expect(await enterAutomation({ ...event(), customerId: "" })).toBe(0); expect(eventIsValid({ ...event(), subject: "customer:2" }, event().shop)).toBe(false); expect(await db.emailAutomationJob.count()).toBe(0); });
  test("requires a signed bridge payload and worker token", async () => {
    const response = await eventAction({ request: new Request("https://app.test/api/email-automation/event", { method: "POST", body: JSON.stringify(event()) }) } as never); expect(response.status).toBe(401);
    const workerResponse = await workerAction({ request: new Request("https://app.test/api/email-automation/worker", { method: "POST", headers: { authorization: "Bearer bad" } }) } as never); expect(workerResponse.status).toBe(401);
    const body = "invalid json"; const signature = createHmac("sha256", process.env.EMAIL_AUTOMATION_BRIDGE_SECRET!).update(body).digest("hex");
    expect((await eventAction({ request: new Request("https://app.test/event", { method: "POST", headers: { "x-agency-email-signature": signature }, body }) } as never)).status).toBe(400);
  });
  test("signed replay enters once and concurrent workers send once", async () => {
    await install(); const body = JSON.stringify(event()); const signature = createHmac("sha256", process.env.EMAIL_AUTOMATION_BRIDGE_SECRET!).update(body).digest("hex");
    for (let i = 0; i < 2; i++) expect((await eventAction({ request: new Request("https://app.test/event", { method: "POST", headers: { "x-agency-email-signature": signature }, body }) } as never)).status).toBe(200);
    expect(await db.emailAutomationJob.count()).toBe(1); now += 1000; await Promise.all([worker(), worker()]); expect(sends).toHaveLength(1);
  });
  test("recovery waits for inactivity and cancels after a purchase", async () => {
    await install("cart.abandoned"); await enterAutomation(event("cart.updated")); await worker(); expect(sends).toHaveLength(0);
    now += 3600_001; converted = true; await drain(); expect(sends).toHaveLength(0); expect((await db.emailAutomationJob.findFirst())?.status).toBe("skipped");
  });
  test("rechecks consent and local suppression at send time", async () => {
    await install(); await enterAutomation(event()); subscribed = false; now += 1000; await drain(); expect(sends).toHaveLength(0);
  });
  test("retries transient failures using the same provider idempotency key", async () => {
    await install(); await enterAutomation(event()); now += 1000; fail = true; await worker(); fail = false; now += 60_001; await worker(); expect(sends).toHaveLength(2); expect(sends[0]).toBe(sends[1]); expect((await db.emailAutomationJob.findFirst({ where: { stepId: "send" } }))?.providerId).toBe("provider-id");
  });
  test("old package jobs do not run against replacement templates", async () => { await install(); await enterAutomation(event()); await db.emailAutomationPackage.updateMany({ data: { revision: "revision-2" } }); now += 1000; await drain(); expect(sends).toHaveLength(0); });
  test("new and empty cart events cancel older runs and stale events cannot revive them", async () => {
    await install("cart.abandoned"); const first = event("cart.updated"); await enterAutomation(first);
    const empty = { ...first, subject: "cart:1:activity2", timestamp: first.timestamp + 1, values: { "cart.id": "activity2", "cart.line_items_count": "0" } };
    expect(await enterAutomation(empty)).toBe(0); expect(await enterAutomation(first)).toBe(0);
    now += 3600_001; await drain(); expect(sends).toHaveLength(0);
  });
  test("late jobs are skipped", async () => { await install(); await enterAutomation(event()); now += 7 * 3600_000; await drain(); expect(sends).toHaveLength(0); });
});
