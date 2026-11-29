import { shopifyServerMock } from "../support/shopify-server-mock";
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
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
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
const {
  createEmailSequenceDeliveryWorker: createAutomationWorker,
  enrollCustomerInMatchingEmailSequences: enterAutomation,
  isAuthenticatedEmailAutomationEvent: eventIsValid,
} = await import("../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server");
// The event route reaches native sequences only through the optional one-time hook (Vite globs are unavailable here).
const { registerOptionalPluginLifecycleHooks } = await import("../../apps/admin/app/lib/optional-plugin-hooks.server");
const unregisterOneTimeEmail = registerOptionalPluginLifecycleHooks(
  await import("../../apps/admin/app/features/email-marketing/one-time-plugin-integration.server"),
);
const { action: eventAction } =
  await import("../../apps/admin/app/routes/api.email-automation.event");
const { action: workerAction } =
  await import("../../apps/admin/app/routes/api.email-automation.worker");
const sql = [
  "20261121000000_email_automation",
  "20261121010000_email_automation_runtime",
  "20261122000000_email_editor",
  "20261122020000_marketing_analytics",
  "20261128100000_email_runtime_v2",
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
): import("../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server").AuthenticatedEmailAutomationEvent => ({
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
  unregisterOneTimeEmail();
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
  test("late jobs are recorded as expired and can be re-queued", async () => {
    await install();
    await enterAutomation(event());
    now += 7 * 3600_000;
    await drain();
    expect(sends).toHaveLength(0);
    const job = await db.emailAutomationJob.findFirst();
    expect(job?.status).toBe("expired");
    expect(job?.error).toContain("Late by");
    const { requeueEmailAutomationJobs } = await import(
      "../../apps/admin/app/features/email-marketing/email-sequence-enrollment-and-delivery.server"
    );
    expect(
      await requeueEmailAutomationJobs("other.myshopify.com", [job!.id], db, now),
    ).toBe(0);
    expect(
      await requeueEmailAutomationJobs("test.myshopify.com", [job!.id], db, now),
    ).toBe(1);
    await drain();
    expect(sends).toHaveLength(1);
  });
});

test("merchant draft save/readback, version conflicts, published delivery and history stay tenant isolated", async () => {
  const { EmailMarketingWorkspaceRepository } =
    await import("../../apps/admin/app/features/email-marketing/email-editor-workspace-repository.server");
  await install();
  const store = new EmailMarketingWorkspaceRepository("test.myshopify.com");
  let state = await store.loadEmailEditorWorkspace();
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
  state = await store.saveEmailEditorDraft(state.version, draft);
  expect(
    (await store.loadEmailEditorWorkspace()).document.templates.hello.subject,
  ).toBe("Owner subject");
  expect(
    JSON.parse((await db.emailAutomationPackage.findFirst())!.payload).emails
      .hello.subject,
  ).not.toBe("Owner subject");
  expect((await db.emailAutomationPackage.findFirst())?.active).toBe(true);
  await expect(store.saveEmailEditorDraft(0, draft)).rejects.toThrow(
    "another tab",
  );
  state = await store.publishSavedEmailWorkflowDraft(state.version);
  expect(state.active).toBe(false);
  expect(state.history).toHaveLength(1);
  // Republishing pins running work to its original revision instead of cancelling it.
  const pinned = await db.emailAutomationJob.findFirst();
  expect(pinned?.status).toBe("pending");
  expect(pinned?.packageRevision).toBe("revision-1");
  expect(
    await db.emailAutomationPackageRevision.findUnique({
      where: {
        shop_revision: { shop: "test.myshopify.com", revision: "revision-1" },
      },
    }),
  ).not.toBeNull();
  const revision = state.publishedRevision!;
  await expect(
    new EmailMarketingWorkspaceRepository(
      "other.myshopify.com",
    ).restorePublishedEmailRevisionIntoDraft(0, revision),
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
  state = await store.saveEmailEditorDraft(state.version, changed);
  state = await store.restorePublishedEmailRevisionIntoDraft(
    state.version,
    revision,
  );
  expect(state.document.templates.hello.subject).toBe("Owner subject");
  expect(state.publishedRevision).toBe(revision);
  await expect(
    store.importAgentPackageIntoEmailDraft(state.version, fixture(), false),
  ).rejects.toThrow("preserved");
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
  const { EmailMarketingWorkspaceRepository } =
    await import("../../apps/admin/app/features/email-marketing/email-editor-workspace-repository.server");
  await install();
  const store = new EmailMarketingWorkspaceRepository("test.myshopify.com");
  const state = await store.loadEmailEditorWorkspace();
  const one = structuredClone(state.document),
    two = structuredClone(state.document);
  one.templates.hello.subject = "First concurrent edit";
  two.templates.hello.subject = "Second concurrent edit";
  const results = await Promise.allSettled([
    store.saveEmailEditorDraft(state.version, one),
    store.saveEmailEditorDraft(state.version, two),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  const saved = await store.loadEmailEditorWorkspace();
  expect(saved.version).toBe(state.version + 1);
  expect([one.templates.hello.subject, two.templates.hello.subject]).toContain(
    saved.document.templates.hello.subject,
  );
});

test("marketing ledger retains sent content, applies signed duplicate/out-of-order receipts and suppresses bounces", async () => {
  const {
    EmailMessageHistoryLedger,
    parseResendEmailEngagementEvent,
    verifyResendWebhookSignatureAndTimestamp,
    calculateObservedEmailEngagementTimes,
  } = {
    ...(await import("../../apps/admin/app/features/marketing-history/email-message-history-ledger.server")),
    ...(await import("../../apps/admin/app/features/marketing-history/email-engagement-event-processing")),
    ...(await import("../../apps/admin/app/features/marketing-history/resend-webhook-signature-verification.server")),
  };
  const { MarketingHistoryRecordRepository } =
    await import("../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server");
  await db.$executeRaw`DELETE FROM MarketingRecord`;
  await install();
  await enterAutomation(event());
  await worker();
  const ledger = new EmailMessageHistoryLedger("test.myshopify.com"),
    store = ledger.store;
  const message = (await store.listRecords<any>("email"))[0].value;
  expect(message.subject).toBeTruthy();
  expect(message.html).toContain("Test address");
  expect(message.providerId).toBe("provider-id");
  const secret = "whsec_" + Buffer.alloc(32, 9).toString("base64"),
    at = Date.now(),
    stamp = String(Math.floor(at / 1000));
  const raw = JSON.stringify({
    type: "email.opened",
    created_at: new Date(at).toISOString(),
    data: { email_id: "provider-id" },
  });
  const signature = createHmac("sha256", Buffer.alloc(32, 9))
    .update(`evt_test.${stamp}.${raw}`)
    .digest("base64");
  const headers = new Headers({
    "svix-id": "evt_test",
    "svix-timestamp": stamp,
    "svix-signature": `v1,${signature}`,
  });
  expect(
    verifyResendWebhookSignatureAndTimestamp(raw, headers, secret, at),
  ).toBe(true);
  expect(
    verifyResendWebhookSignatureAndTimestamp(raw + " ", headers, secret, at),
  ).toBe(false);
  expect(
    verifyResendWebhookSignatureAndTimestamp(raw, headers, secret, at + 400000),
  ).toBe(false);
  const opened = parseResendEmailEngagementEvent(
    JSON.parse(raw),
    "evt_test",
    at,
  )!;
  await ledger.recordEmailEngagementEvent(opened);
  await ledger.recordEmailEngagementEvent(opened);
  await ledger.recordEmailEngagementEvent({
    ...opened,
    id: "earlier-open",
    at: at - 1000,
  });
  await ledger.recordEmailEngagementEvent({
    ...opened,
    id: "late-delivered",
    type: "delivered",
    at: at - 2000,
  });
  let saved = (await store.findRecordById<any>(`email:${message.id}`))!;
  expect(saved.opens).toBe(2);
  expect(saved.status).toBe("opened");
  expect(saved.firstOpenedAt).toBe(at - 1000);
  expect(
    calculateObservedEmailEngagementTimes(saved, at).readingDurationSeconds,
  ).toBeNull();
  await ledger.recordEmailEngagementEvent({
    ...opened,
    id: "bounce",
    type: "bounced",
  });
  expect(
    (
      await db.emailAutomationSuppression.findUnique({
        where: { shop_customerId: { shop: "test.myshopify.com", customerId } },
      })
    )?.reason,
  ).toBe("bounced");
  expect(
    await new MarketingHistoryRecordRepository(
      "another.myshopify.com",
    ).findRecordById(`email:${message.id}`),
  ).toBeNull();
  await ledger.eraseCustomerEmailHistory(customerId);
  await ledger.recordEmailEngagementEvent({ ...opened, id: "after-erasure" });
  expect(await store.listRecords("email")).toHaveLength(0);
  expect(await store.listRecords("event")).toHaveLength(0);
});

test("early receipts reconcile after provider mapping and staff grants are scoped and revocable", async () => {
  const {
    EmailMessageHistoryLedger,
    requireAuthorizedMarketingDashboardAccess,
  } = {
    ...(await import("../../apps/admin/app/features/marketing-history/email-message-history-ledger.server")),
    ...(await import("../../apps/admin/app/features/marketing-history/marketing-dashboard-permissions.server")),
  };
  await db.$executeRaw`DELETE FROM MarketingRecord`;
  const ledger = new EmailMessageHistoryLedger("test.myshopify.com"),
    id = "a".repeat(64),
    at = Date.now();
  await ledger.recordEmailEngagementEvent({
    id: "early-event",
    providerId: "early-provider",
    type: "clicked",
    at,
    receivedAt: at,
    link: "https://example.org",
    messageId: "",
  });
  await ledger.recordEmailSnapshotBeforeSending({
    id,
    customerId,
    workflowId: "welcome",
    stepId: "send",
    templateId: "hello",
    revision: "v1",
    to: "buyer@example.test",
    subject: "Snapshot",
    html: "<p>Original</p>",
    text: "Original",
  });
  await ledger.recordProviderAcceptedEmail(id, "early-provider");
  expect((await ledger.store.findRecordById<any>(`email:${id}`))?.clicks).toBe(
    1,
  );
  expect(await ledger.store.listRecords("receipt")).toHaveLength(0);
  const staff = {
    shop: "test.myshopify.com",
    isOnline: true,
    onlineAccessInfo: { associated_user: { id: 42, account_owner: false } },
  };
  await expect(
    requireAuthorizedMarketingDashboardAccess(staff),
  ).rejects.toBeInstanceOf(Response);
  await ledger.store.saveRecord("grant:42", "grant", "42", { userId: "42" });
  await requireAuthorizedMarketingDashboardAccess(staff);
  await expect(
    requireAuthorizedMarketingDashboardAccess({
      ...staff,
      shop: "other.myshopify.com",
    }),
  ).rejects.toBeInstanceOf(Response);
  await ledger.store.deleteRecordById("grant:42");
  await expect(
    requireAuthorizedMarketingDashboardAccess(staff),
  ).rejects.toBeInstanceOf(Response);
});

test("account linking codes are expiring, single-use and tenant-bound", async () => {
  const { MarketingHistoryRecordRepository } =
    await import("../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server");
  const {
    createExpiringWhatsAppAccountLinkCode,
    verifyAndConsumeWhatsAppAccountLinkCode,
  } =
    await import("../../apps/admin/app/features/marketing-history/whatsapp-customer-account-linking.server");
  await db.$executeRaw`DELETE FROM MarketingRecord`;
  const store = new MarketingHistoryRecordRepository("test.myshopify.com"),
    now = Date.now(),
    id = "conversation:" + "b".repeat(64);
  const issued = await createExpiringWhatsAppAccountLinkCode(
    store,
    customerId,
    now,
  );
  expect(
    await verifyAndConsumeWhatsAppAccountLinkCode(
      new MarketingHistoryRecordRepository("other.myshopify.com"),
      id,
      `LINK ${issued.code}`,
      now,
    ),
  ).toEqual({ linked: false });
  await store.runInDatabaseTransaction(async (tx) =>
    expect(
      await verifyAndConsumeWhatsAppAccountLinkCode(
        tx as any,
        id,
        `LINK ${issued.code}`,
        now,
      ),
    ).toEqual({ linked: true }),
  );
  expect((await store.findRecordById<any>(id))?.customerId).toBe(customerId);
  expect(
    await verifyAndConsumeWhatsAppAccountLinkCode(
      store,
      id,
      `LINK ${issued.code}`,
      now,
    ),
  ).toEqual({ linked: false });
  const expired = await createExpiringWhatsAppAccountLinkCode(
    store,
    customerId,
    now + 61000,
  );
  expect(
    await verifyAndConsumeWhatsAppAccountLinkCode(
      store,
      id,
      `LINK ${expired.code}`,
      now + 700000,
    ),
  ).toEqual({ linked: false });
});

test("SQL reports and streaming exports include customer events; native summary checks write errors and readback", async () => {
  const { EmailMessageHistoryLedger } =
    await import("../../apps/admin/app/features/marketing-history/email-message-history-ledger.server");
  const { MarketingHistoryRecordRepository } =
    await import("../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server");
  const { saveAndVerifyShopifyCustomerMarketingSummary } =
    await import("../../apps/admin/app/features/marketing-history/shopify-customer-summary-synchronization.server");
  const waSql = readFileSync(
    new URL(
      "../../apps/admin/prisma/migrations/20261122000000_whatsapp_automation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const sql of waSql.split(";").filter((x) => x.trim()))
    await db.$executeRawUnsafe(sql);
  await db.$executeRaw`DELETE FROM MarketingRecord`;
  owner = true;
  const ledger = new EmailMessageHistoryLedger("test.myshopify.com"),
    id = "c".repeat(64);
  await ledger.recordEmailSnapshotBeforeSending({
    id,
    customerId,
    workflowId: "report_campaign",
    stepId: "send",
    templateId: "test",
    revision: "v1",
    to: "buyer@example.test",
    subject: "Report snapshot",
    html: "<p>Snapshot</p>",
    text: "Snapshot",
  });
  await ledger.recordProviderAcceptedEmail(id, "report-provider");
  const { loader } = await import("../../apps/admin/app/routes/app.marketing");
  const result: any = await loader({
    request: new Request("https://app.example.org/app/marketing"),
  } as any);
  expect(result.data.counts.sent).toBe(1);
  expect(result.data.messages[0].customerId).toBe(customerId);
  const output = (await loader({
    request: new Request("https://app.example.org/app/marketing?export=yes"),
  } as any)) as Response;
  expect(await output.text()).toContain('"subject":"Report snapshot"');
  let saved: any = null,
    calls = 0;
  const admin = {
    async graphql(_query: string, options: any) {
      calls++;
      if (calls === 1) {
        saved = JSON.parse(options.variables.metafields[0].value);
        return Response.json({
          data: {
            metafieldsSet: { metafields: [{ id: "meta-1" }], userErrors: [] },
          },
        });
      }
      return Response.json({
        data: {
          customer: { id: customerId, marketingSummary: { jsonValue: saved } },
        },
      });
    },
  };
  await saveAndVerifyShopifyCustomerMarketingSummary(
    "test.myshopify.com",
    customerId,
    admin,
  );
  expect(saved.email.messages).toBe(1);
  expect(calls).toBe(2);
  await expect(
    saveAndVerifyShopifyCustomerMarketingSummary(
      "test.myshopify.com",
      customerId,
      {
        graphql: async () =>
          Response.json({
            data: {
              metafieldsSet: {
                userErrors: [{ message: "Missing permission" }],
              },
            },
          }),
      },
    ),
  ).rejects.toThrow("could not be saved");
  const store = new MarketingHistoryRecordRepository("test.myshopify.com");
  expect((await store.findRecordById<any>(`native:${customerId}`)).status).toBe(
    "synced",
  );
  await ledger.eraseEmailMessageAndEngagementHistory(
    (await store.findRecordById<any>(`email:${id}`))!,
  );
  expect((await store.findRecordById<any>(`native:${customerId}`)).status).toBe(
    "pending",
  );
});

test("customer/date filters retain incoming queries in exports and unlink invalidates the previous summary", async () => {
  const { MarketingHistoryRecordRepository } =
    await import("../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server");
  const { WhatsAppConversationRecordRepository } =
    await import("../../apps/admin/app/features/whatsapp-engine/whatsapp-conversation-record-repository.server");
  const { loader, action } =
    await import("../../apps/admin/app/routes/app.marketing");
  await db.$executeRaw`DELETE FROM MarketingRecord`;
  owner = true;
  const store = new MarketingHistoryRecordRepository("test.myshopify.com"),
    now = Date.now(),
    conversationId = "conversation:" + "e".repeat(64);
  await store.saveRecord("incoming:one", "incoming", customerId, {
    id: "one",
    subject: "Customer query",
    receivedAt: now,
    customerId,
  });
  await store.saveRecord(
    "incoming:other",
    "incoming",
    "gid://shopify/Customer/999",
    { id: "other", subject: "Other customer", receivedAt: now },
  );
  const query = new URLSearchParams({ customer: customerId, export: "yes" });
  const output = (await loader({
    request: new Request("https://app.example.org/app/marketing?" + query),
  } as any)) as Response;
  const body = await output.text();
  expect(body).toContain('"subject":"Customer query"');
  expect(body).not.toContain("Other customer");
  query.set("to", "2000-01-01");
  query.set("from", "1999-01-01");
  const excluded = (await loader({
    request: new Request("https://app.example.org/app/marketing?" + query),
  } as any)) as Response;
  expect(await excluded.text()).not.toContain("Customer query");
  await new WhatsAppConversationRecordRepository(
    "test.myshopify.com",
  ).saveRecord(conversationId, "conversation", "", { id: conversationId });
  await store.saveRecord(conversationId, "link", customerId, { customerId });
  await store.saveRecord(`native:${customerId}`, "native-sync", customerId, {
    status: "synced",
  });
  const form = new FormData();
  form.set("intent", "unlink");
  form.set("conversationId", conversationId);
  await action({
    request: new Request("https://app.example.org/app/marketing", {
      method: "POST",
      headers: { origin: "https://app.example.org" },
      body: form,
    }),
  } as any);
  expect(await store.findRecordById(conversationId)).toBeNull();
  expect((await store.findRecordById<any>(`native:${customerId}`)).status).toBe(
    "pending",
  );
});
