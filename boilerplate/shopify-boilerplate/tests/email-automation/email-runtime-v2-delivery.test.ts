import { shopifyServerMock } from "../support/shopify-server-mock";
/** Runtime profile email/2 delivery: deferral, retries, leases, pinning, link tagging, webhooks, interest and scans. */
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { v2Bundle } from "./email-runtime-v2-fixtures";
const dir = mkdtempSync(join(tmpdir(), "agency-email-v2-"));
process.env.DATABASE_URL = `file:${join(dir, "queue.db")}`;
process.env.EMAIL_AUTOMATION_SHOP = "test.myshopify.com";
process.env.EMAIL_AUTOMATION_FROM = "Store <sender@example.test>";
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: {},
  unauthenticated: { admin: () => { throw new Error("Unexpected network lookup"); } },
}));
const { default: db } = await import("../../apps/admin/app/db.server");
const D = await import("../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server");
const A = await import("../../apps/admin/app/features/email-marketing/email-commerce-event-adapters.server");
const I = await import("../../apps/admin/app/features/email-marketing/email-product-interest.server");
const S = await import("../../apps/admin/app/features/email-marketing/email-derived-trigger-scans.server");
const R = await import("../../apps/admin/app/features/email-marketing/email-runtime-settings.server");
for (const name of [
  "20261121000000_email_automation",
  "20261121010000_email_automation_runtime",
  "20261122000000_email_editor",
  "20261122020000_marketing_analytics",
  "20261128100000_email_runtime_v2",
])
  for (const statement of readFileSync(new URL(`../../apps/admin/prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8").split(";").filter((s) => s.trim()))
    await db.$executeRawUnsafe(statement);

const shop = "test.myshopify.com";
const customerId = "gid://shopify/Customer/1";
let now = Date.UTC(2026, 10, 28, 12, 0, 0);
let sent: { id: string; html: string; text: string }[] = [];
let failWith: Error | null = null;
let lastOrderAt: number | null = null;
const delivery = (extra: Record<string, unknown> = {}) => ({
  storeName: "Store", storeUrl: "https://shop.example.com", fromName: "Store", fromAddress: "s@example.com",
  replyTo: "r@example.com", postalAddress: "1 Street", preferencesUrl: "https://shop.example.com/prefs",
  inactivitySeconds: 3600, timezone: "UTC", globalCapCount: 0, globalCapDays: 7, quietHoursStart: "", quietHoursEnd: "", ...extra,
});
const worker = D.createEmailSequenceDeliveryWorker({
  database: db,
  now: () => now,
  lookup: async (_s, id) => ({
    id, firstName: "Ana",
    defaultEmailAddress: { emailAddress: "a@example.com", marketingState: "SUBSCRIBED", marketingUnsubscribeUrl: "https://shop.example.com/unsub" },
    lastOrder: lastOrderAt ? { createdAt: new Date(lastOrderAt).toISOString() } : null,
  }),
  send: async (payload, id) => {
    if (failWith) throw failWith;
    sent.push({ id, html: payload.html, text: payload.text });
    return `p-${id}`;
  },
});
async function install(bundle: Record<string, unknown>, revision = "r1", active = true) {
  await db.emailAutomationPackage.upsert({
    where: { shop },
    create: { shop, payload: JSON.stringify(bundle), revision, active },
    update: { payload: JSON.stringify(bundle), revision, active },
  });
}
const event = (type: string, subject: string, values: Record<string, unknown> = {}) =>
  ({ shop, customerId, event: type, subject, timestamp: now, values }) as never;
beforeEach(async () => {
  for (const t of ["EmailAutomationJob", "EmailAutomationPackage", "EmailAutomationPackageRevision", "EmailAutomationActivity", "EmailAutomationWebhookReceipt", "EmailAutomationBackInStockSubscription", "EmailAutomationInventoryLevel", "MarketingRecord"])
    await db.$executeRawUnsafe(`DELETE FROM "${t}"`);
  now = Date.UTC(2026, 10, 28, 12, 0, 0);
  sent = [];
  failWith = null;
  lastOrderAt = null;
});
afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

describe("sending policy", () => {
  test("quiet hours defer a commercial send to the window end in the store timezone", async () => {
    await install({ ...v2Bundle("customer.login"), delivery: delivery({ timezone: "America/New_York", quietHoursStart: "06:00", quietHoursEnd: "09:00" }) });
    // 12:00Z is 07:00 in New York: inside quiet hours.
    expect(await D.enrollVerifiedEmailEvent(event("customer.login", "customer:1"))).toBe(1);
    expect((await worker()).deferred).toBe(1);
    const job = await db.emailAutomationJob.findFirst();
    expect(job?.status).toBe("pending");
    expect(job?.dueAt.toISOString()).toBe("2026-11-28T14:00:00.000Z");
    now = Date.UTC(2026, 10, 28, 14, 0, 1);
    await worker();
    expect(sent).toHaveLength(1);
  });
  test("the global cap defers (not drops) sends of workflows that opt in", async () => {
    await install({ ...v2Bundle("customer.login", { frequency: { respect_global_cap: true } }), delivery: delivery({ globalCapCount: 1, globalCapDays: 7 }) });
    await db.emailAutomationJob.create({
      data: { id: "old", runId: "old", shop, customerId, subject: "x", workflowId: "other", stepId: "s", packageRevision: "r0", triggeredAt: new Date(now - 86_400_000), dueAt: new Date(now - 86_400_000), status: "done", commercial: true, sendStartedAt: new Date(now - 86_400_000), providerId: "p" },
    });
    await D.enrollVerifiedEmailEvent(event("customer.login", "customer:1"));
    expect((await worker()).deferred).toBe(1);
    const job = await db.emailAutomationJob.findFirst({ where: { workflowId: "wf" } });
    expect(job?.dueAt.getTime()).toBe(now - 86_400_000 + 7 * 86_400_000 + 1000);
    expect(job?.error).toContain("global frequency cap");
    expect(sent).toHaveLength(0);
  });
  test("store links get UTM and amid parameters at send time; line items render", async () => {
    const b = v2Bundle("order.placed", {}, '<a href="https://shop.example.com/p">P</a><a href="https://other.example.org/">O</a>{% for item in order.line_items limit:2 %}<i>{{ item.title }} {{ item.price | money }}</i>{% endfor %}');
    await install({ ...b, delivery: delivery() });
    await D.enrollVerifiedEmailEvent(event("order.placed", "order:5", { "order.id": "5", "order.currency": "EUR", "order.line_items": [{ title: "Mug", quantity: "1", price: "12.5", url: "https://shop.example.com/products/mug" }] }));
    await worker();
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain(`https://shop.example.com/p?utm_source=agency&amp;utm_medium=email&amp;utm_campaign=wf&amp;utm_content=send&amp;amid=${sent[0].id}`);
    expect(sent[0].html).toContain('href="https://other.example.org/"');
    expect(sent[0].html).toContain("<i>Mug €12.50</i>");
  });
});

describe("robustness", () => {
  test("429 and 5xx retry honouring Retry-After, then hold", async () => {
    await install({ ...v2Bundle("customer.login"), delivery: delivery() });
    await D.enrollVerifiedEmailEvent(event("customer.login", "customer:1"));
    failWith = new D.EmailProviderHttpError(429, 600_000);
    await worker();
    let job = await db.emailAutomationJob.findFirst();
    expect([job?.status, job?.attempts, job!.dueAt.getTime() - now]).toEqual(["pending", 1, 600_000]);
    failWith = new D.EmailProviderHttpError(503, null);
    now = job!.dueAt.getTime();
    await worker();
    job = await db.emailAutomationJob.findFirst();
    expect([job?.status, job!.dueAt.getTime() - now]).toEqual(["pending", 120_000]);
    now = job!.dueAt.getTime();
    await worker();
    expect((await db.emailAutomationJob.findFirst())?.status).toBe("held");
    expect(D.parseEmailProviderRetryAfter("30", 0)).toBe(30_000);
    expect(D.parseEmailProviderRetryAfter(new Date(90_000).toUTCString(), 0)).toBe(90_000);
  });
  test("stale processing jobs are reclaimed; ambiguous submissions are held", async () => {
    await install({ ...v2Bundle("customer.login"), delivery: delivery() });
    const base = { runId: "r", shop, customerId, subject: "s", workflowId: "wf", stepId: "send", packageRevision: "r1", triggeredAt: new Date(now), dueAt: new Date(now), status: "processing", claimedAt: new Date(now - 700_000) };
    await db.emailAutomationJob.create({ data: { ...base, id: "unsent" } });
    await db.emailAutomationJob.create({ data: { ...base, id: "ambiguous", sendStartedAt: new Date(now - 650_000) } });
    await db.emailAutomationJob.create({ data: { ...base, id: "fresh", claimedAt: new Date(now - 1000) } });
    const result = await worker();
    expect(result.reclaimed).toBe(2);
    const by = Object.fromEntries((await db.emailAutomationJob.findMany({ where: { id: { in: ["unsent", "ambiguous", "fresh"] } } })).map((j) => [j.id, j.status]));
    expect(by).toEqual({ unsent: "done", ambiguous: "held", fresh: "processing" });
  });
  test("republished packages keep running enrollments on their pinned revision", async () => {
    const v1 = v2Bundle("customer.login", {}, "<p>VERSION ONE</p>");
    await install({ ...v1, delivery: delivery() }, "r1");
    await D.enrollVerifiedEmailEvent(event("customer.login", "customer:1"));
    await db.emailAutomationPackageRevision.create({ data: { shop, revision: "r1", payload: JSON.stringify({ ...v1, delivery: delivery() }) } });
    await install({ ...v2Bundle("customer.login", {}, "<p>VERSION TWO</p>"), delivery: delivery() }, "r2");
    await worker();
    expect(sent[0].html).toContain("VERSION ONE");
  });
  test("inactive packages pause work and activation resumes it", async () => {
    await install({ ...v2Bundle("customer.login"), delivery: delivery() });
    await D.enrollVerifiedEmailEvent(event("customer.login", "customer:1"));
    await db.emailAutomationPackage.update({ where: { shop }, data: { active: false } });
    await worker();
    expect((await db.emailAutomationJob.findFirst())?.status).toBe("paused");
    await db.emailAutomationPackage.update({ where: { shop }, data: { active: true } });
    expect(await D.resumePausedEmailAutomationJobs(shop)).toBe(1);
    await worker();
    expect(sent).toHaveLength(1);
  });
});

describe("webhook adapters", () => {
  const order = {
    id: 42, name: "#1042", order_status_url: "https://shop.example.com/status/42", total_price: "30.00", currency: "USD",
    created_at: new Date(Date.UTC(2026, 10, 28, 11, 0)).toISOString(), customer: { id: 1 },
    line_items: [{ title: "Mug", variant_title: null, quantity: 2, price: "15.00", product_id: 777 }],
  };
  test("orders/create maps order built-ins and line items; guests are skipped", () => {
    const e = A.mapShopifyOrderToEmailEvent(shop, order, null, now)!;
    expect(e.subject).toBe("order:42");
    expect(e.values!["order.number"]).toBe("#1042");
    expect(e.values!["order.line_items"]).toEqual([{ title: "Mug", variant_title: "", quantity: "2", price: "15.00", image_url: "", url: "https://shop.example.com/status/42" }]);
    expect(e.values!["order.product_ids"]).toBe("777");
    expect(A.mapShopifyOrderToEmailEvent(shop, { ...order, customer: null }, null, now)).toBeNull();
  });
  test("an order cancels browse abandonment for its products", async () => {
    await install({ ...v2Bundle("product.viewed"), delivery: delivery() });
    const view = I.mapProductViewToEmailEvent({ shop, customerId, timestamp: now, product: { id: "gid://shopify/Product/777", title: "Mug", url: "https://shop.example.com/products/mug", currency: "USD" } }, shop, now)!;
    expect(await D.enrollVerifiedEmailEvent(view)).toBe(1);
    const job = await db.emailAutomationJob.findFirst();
    expect(job!.dueAt.getTime() - now).toBe(3600_000);
    now += 60_000;
    await D.enrollVerifiedEmailEvent(A.mapShopifyOrderToEmailEvent(shop, { ...order, created_at: new Date(now).toISOString() }, null, now)!);
    expect((await db.emailAutomationJob.findFirst())?.status).toBe("cancelled");
  });
  test("each webhook id is processed once", async () => {
    let calls = 0;
    const ctx = { shop, topic: "ORDERS_CREATE", webhookId: "w1", payload: {} };
    await A.handleEmailWebhookOnce(ctx, async () => ++calls, db);
    await A.handleEmailWebhookOnce(ctx, async () => ++calls, db);
    expect(calls).toBe(1);
  });
  test("customers/create and consent updates", async () => {
    await install({ ...v2Bundle("customer.subscribed"), delivery: delivery() });
    expect(await A.handleShopifyCustomerWebhook({ shop, topic: "CUSTOMERS_UPDATE", webhookId: "", payload: { id: 1, email_marketing_consent: { state: "subscribed" } } }, db)).toBe(1);
    expect(A.mapShopifyCustomerToEmailEvents(shop, "customers/create", { id: 1 }).map((e) => e.event)).toEqual(["customer.created"]);
    await A.handleShopifyCustomerWebhook({ shop, topic: "CUSTOMERS_UPDATE", webhookId: "", payload: { id: 1, email_marketing_consent: { state: "unsubscribed" } } }, db);
    expect((await db.emailAutomationJob.findFirst())?.status).toBe("cancelled");
  });
  test("fulfillments/create maps tracking details", () => {
    const e = A.mapShopifyFulfillmentToEmailEvent(shop, { id: 9, order_id: 42, tracking_company: "UPS", tracking_number: "1Z", tracking_url: "https://ups.example/1Z" }, { name: "#1042", statusPageUrl: "https://shop.example.com/s", customer: { id: customerId } }, now)!;
    expect([e.event, e.subject, e.values!["fulfillment.order_number"], e.values!["fulfillment.tracking_url"]]).toEqual(["fulfillment.shipped", "fulfillment:9", "#1042", "https://ups.example/1Z"]);
  });
});

describe("back in stock", () => {
  test("notify-me subscriptions fan out once when stock returns", async () => {
    await install({ ...v2Bundle("inventory.back_in_stock"), delivery: delivery() });
    const req = { shop, customerId, productId: "gid://shopify/Product/7", variantId: "gid://shopify/ProductVariant/8", timestamp: now };
    expect(I.isBackInStockSubscriptionRequest(req, shop, now)).toBe(true);
    expect(I.isBackInStockSubscriptionRequest({ ...req, customerId: "" }, shop, now)).toBe(false);
    const id = await I.subscribeCustomerToBackInStock(req, db);
    expect(await I.subscribeCustomerToBackInStock(req, db)).toBe(id);
    let graphqlCalls = 0;
    const admin = {
      graphql: async () => {
        graphqlCalls++;
        return Response.json({ data: { shop: { currencyCode: "USD" }, inventoryItem: { variant: { id: req.variantId, title: "Large", price: "20.00", product: { id: req.productId, title: "Chair", handle: "chair" } } } } });
      },
    };
    const level = (available: number, webhookId: string) => ({ shop, topic: "INVENTORY_LEVELS_UPDATE", webhookId, admin, payload: { inventory_item_id: 5, location_id: 1, available } });
    expect(await I.handleShopifyInventoryLevelWebhook(level(0, "a"), "https://shop.example.com", db)).toBe(0);
    expect(await I.handleShopifyInventoryLevelWebhook(level(3, "b"), "https://shop.example.com", db)).toBe(1);
    expect(await I.handleShopifyInventoryLevelWebhook(level(5, "c"), "https://shop.example.com", db)).toBe(0);
    expect(graphqlCalls).toBe(1);
    const job = await db.emailAutomationJob.findFirst();
    expect(JSON.parse(job!.eventData)["inventory.product_url"]).toBe("https://shop.example.com/products/chair");
    // A re-subscription after a notice is a new subject.
    expect(await I.subscribeCustomerToBackInStock(req, db)).not.toBe(id);
  });
});

describe("daily derivation", () => {
  test("win-back, birthday and sunset scans enroll once per period", async () => {
    const bundle = v2Bundle("customer.inactive");
    const birthday = v2Bundle("customer.birthday").workflows[0];
    const sunset = v2Bundle("customer.unengaged").workflows[0];
    await install({ ...bundle, workflows: [bundle.workflows[0], { ...birthday, workflow_id: "bday" }, { ...sunset, workflow_id: "sunset" }], delivery: delivery() });
    const queries: unknown[] = [];
    const graphql = async (query: string, variables: Record<string, unknown>) => {
      queries.push(variables);
      if (query.includes("orders("))
        return { orders: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [
          { id: "gid://shopify/Order/10", createdAt: "2026-08-30T10:00:00Z", customer: { id: customerId, lastOrder: { id: "gid://shopify/Order/10" } } },
          { id: "gid://shopify/Order/11", createdAt: "2026-08-30T11:00:00Z", customer: { id: "gid://shopify/Customer/2", lastOrder: { id: "gid://shopify/Order/99" } } },
        ] } };
      return { customers: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [
        { id: customerId, birthDate: { value: "1990-11-28" } },
        { id: "gid://shopify/Customer/3", birthDate: { value: "1990-11-29" } },
      ] } };
    };
    await db.marketingRecord.create({ data: { shop, id: "email:m1", kind: "email", parent: customerId, payload: JSON.stringify({ customerId, sentAt: now - 200 * 86_400_000, lastOpenedAt: null, lastClickedAt: null }), createdAt: BigInt(now), updatedAt: BigInt(now) } });
    const first = await S.deriveDailyEmailTriggers(shop, { graphql, database: db, now: () => now });
    expect(first).toEqual({ inactive: 1, unengaged: 1, birthday: 1 });
    expect(queries[0]).toEqual({ query: "created_at:2026-08-30", after: null });
    expect(await S.deriveDailyEmailTriggers(shop, { graphql, database: db, now: () => now })).toEqual({ inactive: 0, unengaged: 0, birthday: 0 });
    expect(S.isEmailBirthdayToday("2000-02-29", { y: 2027, mo: 2, d: 28 })).toBe(true);
    expect(S.isEmailBirthdayToday("2000-02-29", { y: 2028, mo: 2, d: 28 })).toBe(false);
  });
});

describe("settings boundary", () => {
  test("getEmailRuntimeSettings reads the published bundle with profile defaults", async () => {
    await install({ ...v2Bundle("customer.login"), delivery: delivery({ timezone: "Asia/Kolkata" }) });
    const s = await R.getEmailRuntimeSettings(shop, db);
    expect([s.source, s.timezone, s.globalCapDays]).toEqual(["bundle", "Asia/Kolkata", 7]);
    expect(R.nextEmailSendTimeOutsideQuietHours(Date.UTC(2026, 0, 1, 23, 30), { timezone: "UTC", quietHoursStart: "22:00", quietHoursEnd: "07:00" })).toBe(Date.UTC(2026, 0, 2, 7, 0));
    expect(R.nextEmailSendTimeUnderGlobalCap(100, [10, 20], { globalCapCount: 3, globalCapDays: 1 })).toBe(100);
  });
});
