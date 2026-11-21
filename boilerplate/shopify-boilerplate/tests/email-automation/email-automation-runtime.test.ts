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
process.env.EMAIL_AUTOMATION_PREFERENCES_URL =
  "https://example.test/preferences";
let owner = true;
mock.module("../../apps/admin/app/shopify.server", () => ({
  authenticate: {
    admin: async () => ({
      session: {
        shop: "test.myshopify.com",
        isOnline: true,
        onlineAccessInfo: { associated_user: { account_owner: owner } },
      },
    }),
  },
  unauthenticated: {
    admin: () => {
      throw new Error("Unexpected network lookup");
    },
  },
}));
const { default: db } = await import("../../apps/admin/app/db.server");
const { createAutomationWorker, enterAutomation, eventIsValid } =
  await import("../../apps/admin/app/lib/email-automation.server");
const { action: eventAction } =
  await import("../../apps/admin/app/routes/api.email-automation.event");
const { action: workerAction } =
  await import("../../apps/admin/app/routes/api.email-automation.worker");
const sql = [
  "20261121000000_email_automation",
  "20261121010000_email_automation_runtime",
  "20261122000000_email_editor",
]
  .map((name) =>
    readFileSync(
      new URL(
        `../../apps/admin/prisma/migrations/${name}/migration.sql`,
        import.meta.url,
      ),
      "utf8",
    ),
  )
  .join("\n");
for (const statement of sql.split(";").filter((s) => s.trim()))
  await db.$executeRawUnsafe(statement);
const customerId = "gid://shopify/Customer/1";
let now = Date.now();
let subscribed = true;
let converted = false;
let sends: string[] = [];
let fail = false;
const worker = createAutomationWorker({
  database: db,
  now: () => now,
  lookup: async () => ({
    id: customerId,
    firstName: "Buyer",
    defaultEmailAddress: {
      emailAddress: "buyer@example.test",
      marketingState: subscribed ? "SUBSCRIBED" : "UNSUBSCRIBED",
      marketingUnsubscribeUrl: "https://example.test/unsubscribe",
    },
    lastOrder: converted ? { createdAt: new Date(now).toISOString() } : null,
  }),
  send: async (_payload, id) => {
    sends.push(id);
    if (fail) throw new Error("Temporary provider failure");
    return "provider-id";
  },
});
const event = (
  type = "customer.login",
): import("../../apps/admin/app/lib/email-automation.server").AutomationEvent => ({
  shop: "test.myshopify.com",
  customerId,
  event: type,
  subject: type === "customer.login" ? "customer:1" : "cart:1:activity1",
  timestamp: now,
  values:
    type === "cart.updated"
      ? { "cart.id": "activity1", "cart.line_items_count": "1" }
      : {},
});
async function install(type = "customer.login") {
  await db.emailAutomationPackage.create({
    data: {
      shop: "test.myshopify.com",
      payload: JSON.stringify(fixture(type)),
      active: true,
      revision: "revision-1",
    },
  });
}
async function drain() {
  await worker();
  await worker();
}
beforeEach(async () => {
  await db.$executeRaw`DELETE FROM EmailAutomationRevision`;
  await db.$executeRaw`DELETE FROM EmailAutomationWorkspace`;
  await db.emailAutomationActivity.deleteMany();
  await db.emailAutomationJob.deleteMany();
  await db.emailAutomationPackage.deleteMany();
  await db.emailAutomationSuppression.deleteMany();
  now = Date.now();
  sends = [];
  subscribed = true;
  converted = false;
  fail = false;
});
afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});
describe("authenticated events and durable execution", () => {
  test("ignores anonymous and mismatched customer identities", async () => {
    await install();
    expect(await enterAutomation({ ...event(), customerId: "" })).toBe(0);
    expect(
      eventIsValid({ ...event(), subject: "customer:2" }, event().shop),
    ).toBe(false);
    expect(await db.emailAutomationJob.count()).toBe(0);
  });
  test("requires a signed bridge payload and worker token", async () => {
    const response = await eventAction({
      request: new Request("https://app.test/api/email-automation/event", {
        method: "POST",
        body: JSON.stringify(event()),
      }),
    } as never);
    expect(response.status).toBe(401);
    const workerResponse = await workerAction({
      request: new Request("https://app.test/api/email-automation/worker", {
        method: "POST",
        headers: { authorization: "Bearer bad" },
      }),
    } as never);
    expect(workerResponse.status).toBe(401);
    const body = "invalid json";
    const signature = createHmac(
      "sha256",
      process.env.EMAIL_AUTOMATION_BRIDGE_SECRET!,
    )
      .update(body)
      .digest("hex");
    expect(
      (
        await eventAction({
          request: new Request("https://app.test/event", {
            method: "POST",
            headers: { "x-agency-email-signature": signature },
            body,
          }),
        } as never)
      ).status,
    ).toBe(400);
  });
  test("signed replay enters once and concurrent workers send once", async () => {
    await install();
    const body = JSON.stringify(event());
    const signature = createHmac(
      "sha256",
      process.env.EMAIL_AUTOMATION_BRIDGE_SECRET!,
    )
      .update(body)
      .digest("hex");
    for (let i = 0; i < 2; i++)
      expect(
        (
          await eventAction({
            request: new Request("https://app.test/event", {
              method: "POST",
              headers: { "x-agency-email-signature": signature },
              body,
            }),
          } as never)
        ).status,
      ).toBe(200);
    expect(await db.emailAutomationJob.count()).toBe(1);
    now += 1000;
    await Promise.all([worker(), worker()]);
    expect(sends).toHaveLength(1);
  });
  test("recovery waits for inactivity and cancels after a purchase", async () => {
    await install("cart.abandoned");
    await enterAutomation(event("cart.updated"));
    await worker();
    expect(sends).toHaveLength(0);
    now += 3600_001;
    converted = true;
    await drain();
    expect(sends).toHaveLength(0);
    expect((await db.emailAutomationJob.findFirst())?.status).toBe("skipped");
  });
  test("rechecks consent and local suppression at send time", async () => {
    await install();
    await enterAutomation(event());
    subscribed = false;
    now += 1000;
    await drain();
    expect(sends).toHaveLength(0);
  });
  test("retries transient failures using the same provider idempotency key", async () => {
    await install();
    await enterAutomation(event());
    now += 1000;
    fail = true;
    await worker();
    fail = false;
    now += 60_001;
    await worker();
    expect(sends).toHaveLength(2);
    expect(sends[0]).toBe(sends[1]);
    expect(
      (await db.emailAutomationJob.findFirst({ where: { stepId: "send" } }))
        ?.providerId,
    ).toBe("provider-id");
  });
  test("old package jobs do not run against replacement templates", async () => {
    await install();
    await enterAutomation(event());
    await db.emailAutomationPackage.updateMany({
      data: { revision: "revision-2" },
    });
    now += 1000;
    await drain();
    expect(sends).toHaveLength(0);
  });
  test("new and empty cart events cancel older runs and stale events cannot revive them", async () => {
    await install("cart.abandoned");
    const first = event("cart.updated");
    await enterAutomation(first);
    const empty = {
      ...first,
      subject: "cart:1:activity2",
      timestamp: first.timestamp + 1,
      values: { "cart.id": "activity2", "cart.line_items_count": "0" },
    };
    expect(await enterAutomation(empty)).toBe(0);
    expect(await enterAutomation(first)).toBe(0);
    now += 3600_001;
    await drain();
    expect(sends).toHaveLength(0);
  });
  test("late jobs are skipped", async () => {
    await install();
    await enterAutomation(event());
    now += 7 * 3600_000;
    await drain();
    expect(sends).toHaveLength(0);
  });
});

test("merchant draft save/readback, version conflicts, published delivery and history stay tenant isolated", async () => {
  const { EmailEditorStore } =
    await import("../../apps/admin/app/lib/email-editor-store.server");
  await install();
  const store = new EmailEditorStore("test.myshopify.com");
  let state = await store.state();
  const draft = state.document;
  draft.delivery = {
    storeName: "Owner store",
    storeUrl: "https://store.example.org",
    fromName: "Owner sender",
    fromAddress: "sender@example.org",
    replyTo: "reply@example.org",
    postalAddress: "Synthetic owner address",
    preferencesUrl: "https://store.example.org/account",
    inactivitySeconds: 900,
  };
  const t = draft.templates.hello;
  t.mode = "designer";
  t.subject = "Owner subject";
  t.design.accent = "#772244";
  t.blocks = [
    { id: "headline", type: "heading", text: "Owner headline" },
    { id: "body", type: "paragraph", text: "Changed by the client" },
    {
      id: "button",
      type: "button",
      text: "Visit",
      url: "{{ store.url | url }}",
    },
  ];
  await enterAutomation(event());
  state = await store.save(state.version, draft);
  expect((await store.state()).document.templates.hello.subject).toBe(
    "Owner subject",
  );
  expect(
    JSON.parse((await db.emailAutomationPackage.findFirst())!.payload).emails
      .hello.subject,
  ).not.toBe("Owner subject");
  expect((await db.emailAutomationPackage.findFirst())?.active).toBe(true);
  await expect(store.save(0, draft)).rejects.toThrow("another tab");
  state = await store.publish(state.version);
  expect(state.active).toBe(false);
  expect(state.history).toHaveLength(1);
  expect((await db.emailAutomationJob.findFirst())?.status).toBe("cancelled");
  const revision = state.publishedRevision!;
  await expect(
    new EmailEditorStore("other.myshopify.com").restore(0, revision),
  ).rejects.toThrow("not found");
  let payload = "";
  const deliver = createAutomationWorker({
    database: db,
    now: () => now,
    lookup: async (_shop, id) => ({
      id,
      firstName: "Buyer",
      defaultEmailAddress: {
        emailAddress: "buyer@example.test",
        marketingState: "SUBSCRIBED",
        marketingUnsubscribeUrl: "https://example.org/unsubscribe",
      },
    }),
    send: async (message) => {
      payload = JSON.stringify(message);
      return "provider-edited";
    },
  });
  await db.emailAutomationPackage.updateMany({ data: { active: true } });
  await enterAutomation({
    ...event(),
    customerId: "gid://shopify/Customer/2",
    subject: "customer:2",
  });
  now += 1000;
  await deliver();
  expect(payload).toContain("Changed by the client");
  expect(payload).toContain("#772244");
  expect(payload).toContain("Owner sender");
  expect(payload).toContain("Synthetic owner address");
  const changed = structuredClone(state.document);
  changed.templates.hello.subject = "Later draft";
  state = await store.save(state.version, changed);
  state = await store.restore(state.version, revision);
  expect(state.document.templates.hello.subject).toBe("Owner subject");
  expect(state.publishedRevision).toBe(revision);
  await expect(store.import(state.version, fixture(), false)).rejects.toThrow(
    "preserved",
  );
});

test("the editor enforces owner access, same-origin writes and invalid content rejection", async () => {
  const { loader, action } =
    await import("../../apps/admin/app/routes/app.email-editor");
  owner = false;
  try {
    await loader({
      request: new Request("https://app.example.org/app/email-editor"),
    } as never);
    throw Error("Expected denial");
  } catch (e) {
    expect((e as Response).status).toBe(403);
  } finally {
    owner = true;
  }
  const cross = await action({
    request: new Request("https://app.example.org/app/email-editor", {
      method: "POST",
      headers: {
        origin: "https://other.example.org",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  } as never);
  expect(cross.status).toBe(403);
  const invalid = await action({
    request: new Request("https://app.example.org/app/email-editor", {
      method: "POST",
      headers: {
        origin: "https://app.example.org",
        "content-type": "application/json",
      },
      body: JSON.stringify({ intent: "save-draft", version: 0, document: {} }),
    }),
  } as never);
  expect(invalid.status).toBe(400);
});

test("disabled published workflows do not enroll new customers", async () => {
  await install();
  const b = fixture();
  Object.assign(b.workflows[0], { enabled: false });
  await db.emailAutomationPackage.updateMany({
    data: { payload: JSON.stringify(b) },
  });
  expect(await enterAutomation(event())).toBe(0);
});

test("concurrent saves cannot overwrite the winning merchant draft", async () => {
  const { EmailEditorStore } =
    await import("../../apps/admin/app/lib/email-editor-store.server");
  await install();
  const store = new EmailEditorStore("test.myshopify.com");
  const state = await store.state();
  const one = structuredClone(state.document),
    two = structuredClone(state.document);
  one.templates.hello.subject = "First concurrent edit";
  two.templates.hello.subject = "Second concurrent edit";
  const results = await Promise.allSettled([
    store.save(state.version, one),
    store.save(state.version, two),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  const saved = await store.state();
  expect(saved.version).toBe(state.version + 1);
  expect([one.templates.hello.subject, two.templates.hello.subject]).toContain(
    saved.document.templates.hello.subject,
  );
});
