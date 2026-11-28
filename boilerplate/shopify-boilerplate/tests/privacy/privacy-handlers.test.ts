/** Shopify GDPR webhooks: customers/data_request export, customers/redact and shop/redact coverage. */
import { shopifyServerMock } from "../support/shopify-server-mock";
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const directory = mkdtempSync(join(tmpdir(), "privacy-handlers-"));
const file = join(directory, "privacy.sqlite");
process.env.DATABASE_URL = `file:${file}`;
process.env.AGENCY_SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");
const sqlite = new Database(file);
const migrations = new URL("../../apps/admin/prisma/migrations/", import.meta.url);
for (const name of readdirSync(migrations).filter((n) => n.startsWith("20")).sort())
  sqlite.exec(readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8"));
sqlite.close();

let webhook: { shop: string; topic: string; payload: any } = { shop: "", topic: "", payload: {} };
let session: Record<string, any> = {};
mock.module("../../apps/admin/app/shopify.server", () =>
  shopifyServerMock({
    authenticate: {
      webhook: async () => ({ ...webhook, session: undefined }),
      admin: async () => ({ session }),
    },
  }),
);

const { default: db } = await import("../../apps/admin/app/db.server");
const { MarketingHistoryRecordRepository } = await import(
  "../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server"
);
const { WhatsAppConversationRecordRepository } = await import(
  "../../apps/admin/app/features/whatsapp-support/whatsapp-conversation-record-repository.server"
);
const { recordAgentEvent } = await import(
  "../../apps/admin/app/features/agent-telemetry/agent-telemetry.server"
);
const P = await import("../../apps/admin/app/features/privacy/customer-data-request-export.server");
const dataRequest = await import("../../apps/admin/app/routes/webhooks.customers.data_request");
const customerRedact = await import("../../apps/admin/app/routes/webhooks.customers.redact");
const shopRedact = await import("../../apps/admin/app/routes/webhooks.shop.redact");
const privacyExports = await import("../../apps/admin/app/routes/app.privacy-exports");

afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

const shop = "privacy.myshopify.com";
const otherShop = "other.myshopify.com";
const gid = "gid://shopify/Customer/42";
const otherGid = "gid://shopify/Customer/77";
const customer = { id: 42, email: "Ann@Example.com", phone: "+1 (555) 010-2000" };
const conv = (n: string) => `conversation:${n.repeat(64)}`;
const linked = conv("a"); // linked to the customer
const byPhone = conv("b"); // unlinked, same phone
const otherCustomers = conv("c"); // same phone but linked to another customer
const stranger = conv("d"); // unrelated phone
const post = () => new Request("https://app.example.com/webhooks", { method: "POST" });

beforeEach(async () => {
  for (const table of [
    "MarketingRecord",
    "WhatsAppRecord",
    "EmailAutomationJob",
    "EmailAutomationSuppression",
    "EmailAutomationActivity",
    "EmailAutomationBackInStockSubscription",
    "EmailAutomationPackageRevision",
    "EmailAutomationWebhookReceipt",
    "EmailAutomationInventoryLevel",
    "AgentEvent",
    "AgentMetricDaily",
    "AgencyChannelSettings",
  ])
    await db.$executeRawUnsafe(`DELETE FROM "${table}"`);
  await seed(shop);
});

async function seed(target: string) {
  const marketing = new MarketingHistoryRecordRepository(target);
  const whatsapp = new WhatsAppConversationRecordRepository(target);
  await marketing.saveRecord("email:m1", "email", gid, {
    id: "m1",
    customerId: gid,
    to: "ann@example.com",
    subject: "Your cart",
    html: "<p>private html body</p>",
    text: "Your cart",
  });
  await marketing.saveRecord("event:m1:open", "event", "m1", { type: "open", at: 1 });
  await marketing.saveRecord(linked, "link", gid, { customerId: gid });
  await marketing.saveRecord(otherCustomers, "link", otherGid, { customerId: otherGid });
  await marketing.saveRecord("pinterest:launch:settings", "pinterest-settings", "", { enabled: true });
  await marketing.saveRecord("pinterest:launch:dashboard", "pinterest-cache", "", { pins: 3 });
  for (const [id, phone] of [
    [linked, "15559990000"],
    [byPhone, "5550102000"],
    [otherCustomers, "+15550102000"],
    [stranger, "15551112222"],
  ]) {
    await whatsapp.saveRecord(id, "conversation", "", { id, phone, lastCustomerAt: 1 });
    await whatsapp.saveRecord(`message:${id}`, "message", id, { id: `message:${id}`, conversationId: id, body: "hello" });
  }
  await db.emailAutomationJob.create({
    data: {
      id: `${target}:job1`,
      shop: target,
      customerId: gid,
      runId: "run1",
      packageRevision: "r1",
      triggeredAt: new Date(),
      workflowId: "abandoned_cart",
      subject: "Your cart",
      stepId: "s1",
      dueAt: new Date(),
    },
  });
  await db.emailAutomationSuppression.create({ data: { shop: target, customerId: gid, reason: "unsubscribed" } });
  await db.emailAutomationActivity.create({ data: { shop: target, customerId: gid, occurredAt: new Date() } });
  await db.emailAutomationBackInStockSubscription.create({
    data: { id: `${target}:bis1`, shop: target, customerId: gid, productId: "p1", variantId: "v1" },
  });
  await db.emailAutomationPackageRevision.create({ data: { shop: target, revision: "r1", payload: "{}" } });
  await db.emailAutomationWebhookReceipt.create({ data: { shop: target, webhookId: "w1", topic: "orders/create" } });
  await db.emailAutomationInventoryLevel.create({ data: { shop: target, inventoryItemId: "i1", available: 0 } });
  await db.agentMetricDaily.create({ data: { tenant: target, agent: "email", metric: "sent", day: "2026-11-28", value: 1 } });
  await db.agencyChannelSettings.create({ data: { shop: target, channel: "pinterest", settings: "{}" } });
  await recordAgentEvent({ tenant: target, agent: "email", type: "sent", id: "ev-email", customer: "ann@example.com" });
  await recordAgentEvent({ tenant: target, agent: "whatsapp", type: "message_in", id: "ev-phone", customer: "15550102000" });
  await recordAgentEvent({ tenant: target, agent: "email", type: "sent", id: "ev-gid", customer: gid });
  await recordAgentEvent({ tenant: target, agent: "email", type: "sent", id: "ev-other", customer: otherGid });
}

describe("customers/data_request", () => {
  test("assembles linked and phone-matched conversations, email ledger, jobs and agent events", async () => {
    const report = await P.assembleCustomerDataExport(shop, { customerId: 42, ...customer }, { requestId: "r1" });
    expect(report.customer.id).toBe(gid);
    expect(report.counts).toEqual({
      emailMessages: 1,
      emailEvents: 1,
      emailIncoming: 0,
      emailJobs: 1,
      emailSuppressions: 1,
      emailActivity: 1,
      backInStockSubscriptions: 1,
      whatsappConversations: 2,
      whatsappMessages: 2,
      agentEvents: 3,
    });
    const conversations = (report.data.whatsapp as any).conversations;
    expect(conversations.map((c: any) => [c.id, c.matchedBy])).toEqual([
      [linked, "customer-link"],
      [byPhone, "phone"],
    ]);
    const message = (report.data.email as any).messages[0];
    expect(message.html).toBeUndefined();
    expect(message.subject).toBe("Your cart");
    expect(message.events).toEqual([{ type: "open", at: 1 }]);
    expect(JSON.stringify(report)).not.toContain("private html body");
  });

  test("the webhook persists a privacy-export record, logs counts only and the owner can download it", async () => {
    const logs: string[] = [];
    const original = console.log;
    console.log = (...args: unknown[]) => void logs.push(args.join(" "));
    try {
      webhook = {
        shop,
        topic: "CUSTOMERS_DATA_REQUEST",
        payload: { customer, orders_requested: [1001], data_request: { id: 9001 } },
      };
      expect((await dataRequest.action({ request: post() } as never)).status).toBe(200);
    } finally {
      console.log = original;
    }
    expect(logs.join("\n")).not.toMatch(/example\.com|555|Customer\/42/i);
    const stored = await P.readCustomerDataExport(shop, "privacy-export:9001");
    expect(stored?.customer.ordersRequested).toEqual(["1001"]);
    expect(stored?.counts.whatsappConversations).toBe(2);
    expect(await P.listCustomerDataExports(otherShop)).toEqual([]);

    session = { shop, isOnline: true, onlineAccessInfo: { associated_user: { id: 1, account_owner: true } } };
    const list = (await privacyExports.loader({
      request: new Request("https://app.example.com/app/privacy-exports"),
    } as never)) as Response;
    expect(list.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await list.json()).exports.map((e: any) => e.id)).toEqual(["privacy-export:9001"]);
    const download = (await privacyExports.loader({
      request: new Request("https://app.example.com/app/privacy-exports?download=privacy-export%3A9001"),
    } as never)) as Response;
    expect(download.headers.get("Content-Disposition")).toContain("attachment");
    expect(download.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await download.json()).requestId).toBe("9001");

    session = { shop, isOnline: true, onlineAccessInfo: { associated_user: { id: 2, account_owner: false } } };
    const denied = await privacyExports
      .loader({ request: new Request("https://app.example.com/app/privacy-exports") } as never)
      .catch((error: unknown) => error);
    expect((denied as Response).status).toBe(403);
  });
});

describe("customers/redact", () => {
  test("erases linked and phone-matched conversations, agent events, back-in-stock and stored exports", async () => {
    webhook = { shop, topic: "CUSTOMERS_DATA_REQUEST", payload: { customer, data_request: { id: 9002 } } };
    await dataRequest.action({ request: post() } as never);
    webhook = { shop, topic: "CUSTOMERS_REDACT", payload: { customer } };
    expect((await customerRedact.action({ request: post() } as never)).status).toBe(200);

    const whatsapp = new WhatsAppConversationRecordRepository(shop);
    expect(await whatsapp.findRecordById(linked)).toBeNull();
    expect(await whatsapp.findRecordById(byPhone)).toBeNull();
    expect(await whatsapp.listRecords("message", byPhone)).toEqual([]);
    expect(await whatsapp.findRecordById(otherCustomers)).not.toBeNull();
    expect(await whatsapp.findRecordById(stranger)).not.toBeNull();

    expect((await db.agentEvent.findMany({ where: { tenant: shop } })).map((e) => e.id)).toEqual(["ev-other"]);
    expect(await db.emailAutomationBackInStockSubscription.count({ where: { shop } })).toBe(0);
    expect(await db.emailAutomationJob.count({ where: { shop } })).toBe(0);
    expect(await P.readCustomerDataExport(shop, "privacy-export:9002")).toBeNull();
    expect(await new MarketingHistoryRecordRepository(shop).findRecordById("email:m1")).toBeNull();

    const after = await P.assembleCustomerDataExport(shop, { customerId: 42, ...customer });
    expect(Object.values(after.counts).every((count) => count === 0)).toBe(true);
  });
});

describe("shop/redact", () => {
  test("removes telemetry, settings, revisions, receipts, inventory and cached Pinterest records for one shop", async () => {
    await seed(otherShop);
    webhook = { shop, topic: "SHOP_REDACT", payload: {} };
    expect((await shopRedact.action({ request: post() } as never)).status).toBe(200);

    const scoped = { where: { shop } };
    const tenant = { where: { tenant: shop } };
    expect(await db.agentEvent.count(tenant)).toBe(0);
    expect(await db.agentMetricDaily.count(tenant)).toBe(0);
    expect(await db.agencyChannelSettings.count(scoped)).toBe(0);
    expect(await db.emailAutomationPackageRevision.count(scoped)).toBe(0);
    expect(await db.emailAutomationWebhookReceipt.count(scoped)).toBe(0);
    expect(await db.emailAutomationBackInStockSubscription.count(scoped)).toBe(0);
    expect(await db.emailAutomationInventoryLevel.count(scoped)).toBe(0);
    expect(await db.marketingRecord.count(scoped)).toBe(0);
    expect(await new MarketingHistoryRecordRepository(shop).findRecordById("pinterest:launch:settings")).toBeNull();
    expect(await db.whatsAppRecord.count(scoped)).toBe(0);

    // The other shop keeps everything.
    expect(await db.agentEvent.count({ where: { tenant: otherShop } })).toBe(4);
    expect(await db.agencyChannelSettings.count({ where: { shop: otherShop } })).toBe(1);
    expect(
      await new MarketingHistoryRecordRepository(otherShop).findRecordById("pinterest:launch:dashboard"),
    ).toEqual({ pins: 3 });
  });
});
