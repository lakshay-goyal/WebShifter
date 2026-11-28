import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import * as engine from "../../apps/admin/app/features/whatsapp-support/whatsapp-chatbot-workflow-engine.mjs";
import {
  WhatsAppConversationRecordRepository,
  WHATSAPP_WORKER_LEASE_MS,
  runWithExclusiveWhatsAppWorkerLock,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  saveWhatsAppWorkflowDraft,
  publishSavedWhatsAppWorkflowDraft,
  saveWhatsAppBusinessAccountConnection,
  setWhatsAppChatbotSendingEnabled,
  recordIncomingWhatsAppWebhookEvents,
  processPendingWhatsAppMessages,
  buildWhatsAppConversationId,
  saveWhatsAppRuntimeSettings,
  loadWhatsAppRuntimeSettings,
  sweepIdleWhatsAppConversations,
  eraseWhatsAppConversationAndHistory,
  type WhatsAppSupportConversation,
  type WhatsAppConversationMessage,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server";
import {
  lookupShopifyOrderStatusForWhatsApp,
  selectVerifiedWhatsAppOrder,
  whatsAppPhoneNumbersMatch,
  READ_WHATSAPP_ORDER_STATUS_QUERY,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-order-status-lookup.server";
import type {
  WhatsAppCloudApiCredentials,
  WhatsAppBusinessAccountConnection,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-cloud-api-client.server";
import { createVerifiedWhatsAppWebhookRouteHandlers } from "../../apps/admin/app/features/whatsapp-support/whatsapp-webhook-request-handlers.server";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

process.env.WHATSAPP_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString("base64");

// ---- Shared golden vectors (agents/contracts/whatsapp, vendored by agents/contracts/sync.mjs) ----
const vectorFile = new URL(
  "../../contracts/agency/whatsapp/conversation-vectors.json",
  import.meta.url,
);
const vectors = JSON.parse(readFileSync(vectorFile, "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function applyPatch(bundle: any, patch: any[] = []) {
  const out = clone(bundle);
  for (const edit of patch) {
    let cursor = out;
    for (const key of edit.path.slice(0, -1))
      cursor =
        key && typeof key === "object"
          ? cursor.find((x: any) => x.id === key.id)
          : cursor[key];
    const last = edit.path[edit.path.length - 1];
    const key =
      typeof last === "object"
        ? cursor.findIndex((x: any) => x.id === last.id)
        : last;
    if (edit.op === "delete") {
      if (Array.isArray(cursor)) cursor.splice(key, 1);
      else delete cursor[key];
    } else cursor[key] = clone(edit.value);
  }
  return out;
}
function canonical(value: any): any {
  if (Array.isArray(value)) return value.length ? value.map(canonical) : [];
  if (value && typeof value === "object") {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return keys.length
      ? Object.fromEntries(keys.map((k) => [k, canonical(value[k])]))
      : [];
  }
  return value;
}
function runVectorCase(c: any) {
  const bundle = engine.validateWhatsAppChatbotWorkflowPackage(
    applyPatch(vectors.bundles[c.bundle], c.patch),
  );
  const answers = clone(c.adapters?.order_status?.results ?? []);
  const available = c.adapters?.order_status?.available === true;
  let state: any = null;
  return c.steps.map((s: any) => {
    const options = {
      revision: c.revision,
      token: s.token,
      now: s.now ?? s.at,
      settings: c.settings,
      context: c.context,
      lookups: { order_status: available },
      contact: c.contact,
    };
    let r: any;
    if (s.sweep)
      r = engine.expireIdleWhatsAppChatbotConversation(bundle, state, options);
    else {
      const inbound = { ...s.inbound };
      if (inbound.kind === "choice" && inbound.option) {
        const node = bundle.graph.nodes.find((n) => n.id === state.node)!;
        inbound.choice = `${state.choiceToken}:${node.options!.findIndex((o) => o.id === inbound.option)}`;
        delete inbound.option;
      }
      r = engine.advanceWhatsAppChatbotConversation(
        bundle,
        state,
        { ...inbound, contact: c.contact, timestamp: s.at },
        options,
      );
    }
    const outgoing = [...r.outgoing],
      transitions = [...r.transitions],
      lookups: unknown[] = [];
    while (r.lookup) {
      lookups.push(r.lookup);
      const answer = answers.shift() ?? { outcome: "error" };
      r = engine.advanceWhatsAppChatbotConversation(
        bundle,
        r.conversation,
        {
          kind: "lookup_result",
          outcome: answer.outcome,
          values: answer.values ?? {},
          contact: c.contact,
          timestamp: s.at,
        },
        { ...options, token: `${s.token}_l${lookups.length}` },
      );
      outgoing.push(...r.outgoing);
      transitions.push(...r.transitions);
    }
    state = r.conversation;
    return { outgoing, transitions, lookups, state };
  });
}
test("vendored contract matches the canonical agents/contracts copy", () => {
  const canonicalFile = new URL(
    "../../../../agents/contracts/whatsapp/conversation-vectors.json",
    import.meta.url,
  );
  let source = "";
  try {
    source = readFileSync(canonicalFile, "utf8");
  } catch {
    return; // Client repositories carry only the vendored copy.
  }
  expect(readFileSync(vectorFile, "utf8")).toBe(source);
});
test(`Shopify engine passes all ${vectors.cases.length} golden conversations`, () => {
  expect(vectors.runtime_profile).toBe(engine.WHATSAPP_RUNTIME_PROFILE);
  expect(vectors.cases.length).toBeGreaterThanOrEqual(30);
  for (const c of vectors.cases) {
    const observed = runVectorCase(c);
    c.steps.forEach((s: any, i: number) => {
      for (const key of ["outgoing", "transitions", "lookups", "state"])
        expect({ id: `${c.id}#${i + 1}.${key}`, v: canonical(observed[i][key]) }).toEqual({
          id: `${c.id}#${i + 1}.${key}`,
          v: canonical(s.expect[key]),
        });
    });
  }
});
test("Shopify validator agrees with every validation vector", () => {
  for (const c of vectors.validation_cases) {
    let accepted = true;
    try {
      engine.validateWhatsAppChatbotWorkflowPackage(
        applyPatch(vectors.bundles[c.bundle], c.patch),
      );
    } catch {
      accepted = false;
    }
    expect({ id: c.id, accepted }).toEqual({ id: c.id, accepted: c.valid });
  }
});
test("runtime profile limits match the machine-readable contract", () => {
  const profile = JSON.parse(
    readFileSync(
      new URL(
        "../../contracts/agency/whatsapp/runtime-profile.v2.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  expect(profile.profile).toBe(engine.WHATSAPP_RUNTIME_PROFILE);
  expect(profile.limits.id_length).toBe(engine.WHATSAPP_RUNTIME_LIMITS.id_length);
  expect(profile.limits.max_auto_steps.max).toBe(
    engine.WHATSAPP_RUNTIME_LIMITS.max_auto_steps,
  );
  expect(profile.limits.keyword_length).toBe(
    engine.WHATSAPP_RUNTIME_LIMITS.keyword_length,
  );
  expect(profile.runtime_variables.keys).toEqual([
    ...engine.WHATSAPP_RUNTIME_VARIABLE_KEYS,
  ]);
  expect(Object.keys(profile.lookups)).toEqual(
    Object.keys(engine.WHATSAPP_RUNTIME_LOOKUPS),
  );
});

// ---- Settings ----
test("runtime settings normalize defaults and reject invalid client input", () => {
  expect(engine.normalizeWhatsAppRuntimeSettings({})).toEqual({
    business_hours: null,
    session_timeout_minutes: 60,
    stop_confirmation: "",
    start_keywords: ["start"],
    order_lookup_enabled: false,
    store_name: "",
  });
  for (const bad of [
    { business_hours: { timezone: "Mars/Base", weekly: {} } },
    {
      business_hours: {
        timezone: "Asia/Kolkata",
        weekly: { mon: [["18:00", "09:00"]] },
      },
    },
    { session_timeout_minutes: 2 },
    { stop_confirmation: "Bye {{name}}" },
    { start_keywords: [] },
    { order_lookup_enabled: "yes" },
  ])
    expect(() => engine.normalizeWhatsAppRuntimeSettings(bad as never)).toThrow();
  const hours = {
    timezone: "America/New_York",
    weekly: { mon: [["09:00", "17:00"] as [string, string]] },
  };
  // Monday 2027-01-04 15:00 UTC is 10:00 in New York.
  expect(
    engine.isWithinWhatsAppBusinessHours(hours, Date.UTC(2027, 0, 4, 15)),
  ).toBe(true);
  expect(
    engine.isWithinWhatsAppBusinessHours(hours, Date.UTC(2027, 0, 4, 23)),
  ).toBe(false);
});

// ---- Order adapter ----
const order = {
  name: "#1001",
  email: "asha@example.test",
  phone: null,
  cancelledAt: null,
  displayFinancialStatus: "PARTIALLY_PAID",
  displayFulfillmentStatus: "FULFILLED",
  statusPageUrl: "https://shop.example/status/1001",
  customer: {
    defaultEmailAddress: { emailAddress: "asha@example.test" },
    defaultPhoneNumber: { phoneNumber: "+91 98765 43210" },
  },
  billingAddress: { phone: null },
  shippingAddress: { phone: null },
  fulfillments: [{ trackingInfo: [{ url: "https://track.example/abc" }] }],
};
test("Shopify order lookup verifies number plus phone or email", () => {
  expect(whatsAppPhoneNumbersMatch("919876543210", "+91 98765-43210")).toBe(
    true,
  );
  expect(whatsAppPhoneNumbersMatch("123", "123")).toBe(false);
  expect(
    selectVerifiedWhatsAppOrder([order], {
      order_number: "1001",
      phone: "919876543210",
    }),
  ).toEqual({
    outcome: "found",
    values: {
      "order.number": "#1001",
      "order.status": "partially paid",
      "order.fulfillment_status": "fulfilled",
      "order.tracking_url": "https://track.example/abc",
    },
  });
  expect(
    selectVerifiedWhatsAppOrder([order], {
      order_number: "1001",
      phone: "15550001111",
    }).outcome,
  ).toBe("not_found");
  expect(
    selectVerifiedWhatsAppOrder([order], {
      order_number: "#1001",
      email: "ASHA@example.test",
      phone: "15550001111",
    }).outcome,
  ).toBe("found");
  expect(
    selectVerifiedWhatsAppOrder([order], {
      order_number: "1002",
      phone: "919876543210",
    }).outcome,
  ).toBe("not_found");
});
test("Shopify order lookup queries orders by name and maps errors", async () => {
  const calls: unknown[] = [];
  const ok = await lookupShopifyOrderStatusForWhatsApp(
    async (query, variables) => {
      calls.push({ query, variables });
      return { data: { orders: { nodes: [order] } } };
    },
    { order_number: "1001", phone: "+919876543210" },
  );
  expect(ok.outcome).toBe("found");
  expect(calls).toEqual([
    {
      query: READ_WHATSAPP_ORDER_STATUS_QUERY,
      variables: { query: 'name:"#1001"' },
    },
  ]);
  expect(
    (
      await lookupShopifyOrderStatusForWhatsApp(
        async () => ({ errors: ["ACCESS_DENIED"] }),
        { order_number: "1001", phone: "1" },
      )
    ).outcome,
  ).toBe("error");
  expect(
    (
      await lookupShopifyOrderStatusForWhatsApp(
        async () => {
          throw new Error("network");
        },
        { order_number: "1001", phone: "1" },
      )
    ).outcome,
  ).toBe("error");
  expect(
    (
      await lookupShopifyOrderStatusForWhatsApp(async () => ({}), {
        order_number: 'x" OR name:*',
        phone: "1",
      })
    ).outcome,
  ).toBe("not_found");
});

// ---- Orchestration with the vector bundle ----
const credentials: WhatsAppCloudApiCredentials = {
  appId: "111111",
  wabaId: "222222",
  phoneId: "333333",
  apiVersion: "v27.0",
  token: "TEST_TOKEN_NO_REAL_CREDENTIALS_123",
  appSecret: "a".repeat(32),
  verifyToken: "test-verify-token",
};
const account = `${credentials.wabaId}:${credentials.phoneId}`;
function database() {
  const sql = new Database(":memory:");
  for (const migration of [
    "20261122000000_whatsapp_automation",
    "20261122020000_marketing_analytics",
  ])
    sql.exec(
      readFileSync(
        new URL(
          `../../apps/admin/prisma/migrations/${migration}/migration.sql`,
          import.meta.url,
        ),
        "utf8",
      ),
    );
  const statement = (parts: TemplateStringsArray) => parts.join("?");
  const adapter = {
    async $queryRaw(parts: TemplateStringsArray, ...values: unknown[]) {
      return sql.query(statement(parts)).all(...(values as (string | number)[]));
    },
    async $executeRaw(parts: TemplateStringsArray, ...values: unknown[]) {
      return sql.query(statement(parts)).run(...(values as (string | number)[]))
        .changes;
    },
    async $transaction<T>(fn: (adapter: unknown) => Promise<T>) {
      sql.exec("BEGIN");
      try {
        const result = await fn(adapter);
        sql.exec("COMMIT");
        return result;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return {
    sql,
    store: new WhatsAppConversationRecordRepository(
      "client.myshopify.com",
      adapter as unknown as PrismaClient,
    ),
  };
}
async function configured(
  store: WhatsAppConversationRecordRepository,
  settings: Record<string, unknown> = {},
) {
  const draft = await saveWhatsAppWorkflowDraft(
    store,
    clone(vectors.bundles.base),
    "",
  );
  await publishSavedWhatsAppWorkflowDraft(store, draft.etag);
  await saveWhatsAppBusinessAccountConnection(
    store,
    "client.myshopify.com",
    credentials,
    30,
  );
  const connection =
    (await store.findRecordById<WhatsAppBusinessAccountConnection>(
      "connection",
    ))!;
  connection.verifiedAt = connection.webhookVerifiedAt = connection.subscribedAt =
    Date.now();
  await store.saveRecord("connection", "connection", "", connection);
  await setWhatsAppChatbotSendingEnabled(store, true);
  await saveWhatsAppRuntimeSettings(store, settings);
}
let sequence = 0;
function webhook(message: Record<string, unknown>, contact = "919876543210") {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: credentials.wabaId,
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: credentials.phoneId },
              contacts: [{ wa_id: contact, profile: { name: "Asha Rao" } }],
              messages: [
                {
                  id: `wamid.v2-${++sequence}`,
                  from: contact,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  ...message,
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
const say = (body: string) => webhook({ type: "text", text: { body } });
async function sentBodies(store: WhatsAppConversationRecordRepository) {
  const rows = await store.listRecords<WhatsAppConversationMessage>(
    "message",
    buildWhatsAppConversationId("919876543210", account),
    100,
    0,
    true,
  );
  return rows
    .filter((r) => r.value.actor === "bot")
    .map((r) => `${r.value.status}:${r.value.body}`);
}
async function choose(
  store: WhatsAppConversationRecordRepository,
  option: string,
) {
  const chat = (await store.findRecordById<WhatsAppSupportConversation>(
    buildWhatsAppConversationId("919876543210", account),
  ))!;
  const node = vectors.bundles.base.graph.nodes.find(
    (n: any) => n.id === chat.node,
  );
  const index = node.options.findIndex((o: any) => o.id === option);
  return webhook({
    type: "interactive",
    interactive: {
      type: "button_reply",
      button_reply: { id: `${chat.choiceToken}:${index}`, title: option },
    },
  });
}
test("order_status lookup runs through the platform adapter with the WhatsApp phone", async () => {
  const { store, sql } = database();
  try {
    await configured(store, { order_lookup_enabled: true });
    const requests: unknown[] = [];
    const lookupOrderStatus = async (request: any) => {
      requests.push(request);
      return selectVerifiedWhatsAppOrder([order], request);
    };
    const deliver = async () => `wamid.out-${++sequence}`;
    for (const body of [say("Hi")]) {
      await recordIncomingWhatsAppWebhookEvents(store, body, credentials);
      await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, {
        lookupOrderStatus,
      });
    }
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "order"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, {
      lookupOrderStatus,
    });
    await recordIncomingWhatsAppWebhookEvents(store, say("1001"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, {
      lookupOrderStatus,
    });
    expect(requests).toEqual([{ order_number: "1001", phone: "919876543210" }]);
    const bodies = await sentBodies(store);
    expect(bodies).toContain(
      "accepted:Order #1001 is partially paid (fulfilled). Track it: https://track.example/abc",
    );
  } finally {
    sql.close();
  }
});
test("order lookup switched off in settings follows unavailable without calling the adapter", async () => {
  const { store, sql } = database();
  try {
    await configured(store, { order_lookup_enabled: false });
    let called = 0;
    const options = {
      lookupOrderStatus: async () => {
        called++;
        return { outcome: "found" as const };
      },
    };
    const deliver = async () => `wamid.out-${++sequence}`;
    await recordIncomingWhatsAppWebhookEvents(store, say("Hi"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, options);
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "order"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, options);
    await recordIncomingWhatsAppWebhookEvents(store, say("1001"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, options);
    expect(called).toBe(0);
    const chat = (await store.findRecordById<WhatsAppSupportConversation>(
      buildWhatsAppConversationId("919876543210", account),
    ))!;
    expect(chat.node).toBe("human");
    expect(chat.status).toBe("waiting_for_human");
  } finally {
    sql.close();
  }
});
test("STOP dispatches exactly one confirmation while suppressed; START re-subscribes with evidence", async () => {
  const { store, sql } = database();
  try {
    await configured(store, { stop_confirmation: "Unsubscribed. Send START to return." });
    const deliver = async () => `wamid.out-${++sequence}`;
    for (const text of ["Hi", "STOP", "hello", "STOP", "start"]) {
      await recordIncomingWhatsAppWebhookEvents(store, say(text), credentials);
      await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    }
    const bodies = await sentBodies(store);
    expect(bodies.filter((b) => b.includes("Unsubscribed."))).toEqual([
      "accepted:Unsubscribed. Send START to return.",
    ]);
    expect(bodies[bodies.length - 1]).toBe(
      "accepted:Welcome. Choose a topic or type MENU at any time.",
    );
    const id = buildWhatsAppConversationId("919876543210", account);
    const evidence = await store.listRecords<{ status: string; keyword: string }>(
      "consent-evidence",
      id,
      10,
      0,
      true,
    );
    expect(evidence.map((e) => `${e.value.status}:${e.value.keyword}`)).toEqual([
      "opted_out:stop",
      "opted_in:start",
    ]);
    const chat = (await store.findRecordById<WhatsAppSupportConversation>(id))!;
    expect(chat.status).toBe("bot_active");
    expect(chat.consent?.status).toBe("opted_in");
  } finally {
    sql.close();
  }
});
test("profile name and store name fill runtime variables; Hindi choice is sent in Hindi", async () => {
  const { store, sql } = database();
  try {
    await configured(store, { store_name: "Northwind Sample" });
    const deliver = async () => `wamid.out-${++sequence}`;
    await recordIncomingWhatsAppWebhookEvents(store, say("Hi"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "account"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    expect(await sentBodies(store)).toContain(
      "accepted:Hi Asha, account help for Northwind Sample is on our website.",
    );
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "menu"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "language"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    await recordIncomingWhatsAppWebhookEvents(store, await choose(store, "hi"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    const bodies = await sentBodies(store);
    expect(bodies[bodies.length - 1]).toBe("accepted:स्वागत है। एक विषय चुनें।");
  } finally {
    sql.close();
  }
});
test("after-hours handoff routes to the after_hours handler from saved business hours", async () => {
  const { store, sql } = database();
  try {
    // No open ranges at all: every handoff is after hours.
    await configured(store, {
      business_hours: { timezone: "Asia/Kolkata", weekly: {} },
    });
    const deliver = async () => `wamid.out-${++sequence}`;
    await recordIncomingWhatsAppWebhookEvents(store, say("human"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver);
    const chat = (await store.findRecordById<WhatsAppSupportConversation>(
      buildWhatsAppConversationId("919876543210", account),
    ))!;
    expect(chat.node).toBe("after_hours");
    expect((await sentBodies(store))[0]).toContain("We are closed now.");
    expect((await loadWhatsAppRuntimeSettings(store)).business_hours?.timezone).toBe(
      "Asia/Kolkata",
    );
  } finally {
    sql.close();
  }
});
test("idle sweep closes windows past 24 hours without sending", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    const deliver = async () => `wamid.out-${++sequence}`;
    await recordIncomingWhatsAppWebhookEvents(store, say("Hi"), credentials);
    await processPendingWhatsAppMessages(store, "client.myshopify.com", deliver, {
      sweep: false,
    });
    const id = buildWhatsAppConversationId("919876543210", account);
    const changed = await sweepIdleWhatsAppConversations(
      store,
      await loadWhatsAppRuntimeSettings(store),
      Date.now() + 25 * 3_600_000,
    );
    expect(changed).toBe(1);
    const chat = (await store.findRecordById<WhatsAppSupportConversation>(id))!;
    expect([chat.status, chat.node, chat.resolution]).toEqual([
      "closed",
      "expired",
      "window_expired",
    ]);
    expect((await store.listRecords("outbox", "pending")).length).toBe(0);
  } finally {
    sql.close();
  }
});

// ---- Inline processing and lock lease ----
test("signed webhook processes replies inline right after persisting", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    const sent: string[] = [];
    const handlers = createVerifiedWhatsAppWebhookRouteHandlers(() => store, {
      inline: "await",
      processInline: (s, shop) =>
        processPendingWhatsAppMessages(
          s,
          shop,
          async (_c, payload) => {
            sent.push(JSON.stringify(payload));
            return `wamid.inline-${++sequence}`;
          },
          { sweep: false },
        ),
    });
    const raw = JSON.stringify(say("Hi"));
    const response = await handlers.action({
      params: { shop: "client.myshopify.com" },
      request: new Request("https://local.test/api/whatsapp/client.myshopify.com", {
        method: "POST",
        body: raw,
        headers: {
          "x-hub-signature-256":
            "sha256=" +
            createHmac("sha256", credentials.appSecret).update(raw).digest("hex"),
        },
      }),
    } as unknown as ActionFunctionArgs);
    expect(response.status).toBe(200);
    expect(sent.length).toBe(1);
    expect((await store.listRecords("inbound", "pending")).length).toBe(0);
  } finally {
    sql.close();
  }
});
test("an abandoned lock lease expires: verification and erasure no longer fail", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    const handlers = createVerifiedWhatsAppWebhookRouteHandlers(() => store, {
      inline: "off",
    });
    await store.saveRecord("lock", "lock", "", {
      token: "crashed-worker",
      acquiredAt: Date.now() - WHATSAPP_WORKER_LEASE_MS - 1000,
    });
    await store.saveRecord("outbox:message:x", "outbox", "sending", {
      state: "sending",
      messageId: "message:x",
    });
    const challenge = await handlers.loader({
      request: new Request(
        "https://local.test/api/whatsapp/client.myshopify.com?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=777",
      ),
      params: { shop: "client.myshopify.com" },
    } as unknown as LoaderFunctionArgs);
    expect(challenge.status).toBe(200);
    expect((await store.listRecords("outbox", "held")).length).toBe(1);
    expect(await store.findRecordById("lock")).toBeNull();
    // A live lease is still respected (after brief retries).
    await store.saveRecord("lock", "lock", "", {
      token: "live-worker",
      acquiredAt: Date.now(),
      expiresAt: Date.now() + WHATSAPP_WORKER_LEASE_MS,
    });
    await expect(
      runWithExclusiveWhatsAppWorkerLock(store, async () => 1, {
        attempts: 2,
        retryMs: 1,
      }),
    ).rejects.toThrow("busy");
    await store.deleteRecordById("lock");
    await eraseWhatsAppConversationAndHistory(
      store,
      buildWhatsAppConversationId("919876543210", account),
    );
  } finally {
    sql.close();
  }
});
test("bundles with or without meta import as drafts", async () => {
  const { store, sql } = database();
  try {
    const withMeta = {
      ...clone(vectors.bundles.base),
      meta: {
        tenant: "client",
        package_revision: `sha256:${"a".repeat(64)}`,
        agent: { name: "whatsapp_agent", version: "2.0.0" },
        generated_at: "2027-01-04T06:00:00.000Z",
        runtime_profile: "whatsapp/2",
      },
    };
    const first = await saveWhatsAppWorkflowDraft(store, withMeta, "");
    expect(first.bundle.meta?.runtime_profile).toBe("whatsapp/2");
    expect(await store.findRecordById("published")).toBeNull();
    const second = await saveWhatsAppWorkflowDraft(
      store,
      clone(vectors.bundles.base),
      first.etag,
    );
    expect(second.bundle.meta).toBeUndefined();
  } finally {
    sql.close();
  }
});
test("client settings form round-trips business hours, keywords and toggles", async () => {
  const { parseWhatsAppRuntimeSettingsForm, formatWhatsAppBusinessHoursRanges } =
    await import(
      "../../apps/admin/app/features/whatsapp-support/whatsapp-runtime-settings-form"
    );
  const form = new FormData();
  form.set("timezone", "Asia/Kolkata");
  form.set("hours_mon", "9:00-13:00, 14:00-18:00");
  form.set("hours_sat", "");
  form.set("sessionTimeoutMinutes", "45");
  form.set("stopConfirmation", "  Done. Send START to come back. ");
  form.set("startKeywords", "start, resume ,");
  form.set("orderLookupEnabled", "yes");
  form.set("storeName", "Northwind Sample");
  const settings = parseWhatsAppRuntimeSettingsForm(form);
  expect(settings).toEqual({
    business_hours: {
      timezone: "Asia/Kolkata",
      weekly: {
        mon: [
          ["09:00", "13:00"],
          ["14:00", "18:00"],
        ],
      },
    },
    session_timeout_minutes: 45,
    stop_confirmation: "Done. Send START to come back.",
    start_keywords: ["start", "resume"],
    order_lookup_enabled: true,
    store_name: "Northwind Sample",
  });
  expect(formatWhatsAppBusinessHoursRanges(settings.business_hours!.weekly.mon)).toBe(
    "09:00-13:00, 14:00-18:00",
  );
  form.set("alwaysOpen", "yes");
  expect(parseWhatsAppRuntimeSettingsForm(form).business_hours).toBeNull();
  form.set("hours_tue", "nine to five");
  form.delete("alwaysOpen");
  expect(() => parseWhatsAppRuntimeSettingsForm(form)).toThrow("HH:MM");
});
test("the agent-exported contract fixture imports as a draft and runs the order lookup", async () => {
  const exported = JSON.parse(
    readFileSync(
      new URL(
        "../../contracts/agency/whatsapp/fixtures/northstar-demo.bundle.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const checked = engine.validateWhatsAppChatbotWorkflowPackage(exported);
  expect(checked.meta?.runtime_profile).toBe("whatsapp/2");
  const node = checked.graph.nodes.find((n) => n.type === "lookup")!;
  expect(node.lookup).toBe("order_status");
  const { store, sql } = database();
  try {
    const draft = await saveWhatsAppWorkflowDraft(store, exported, "");
    expect(draft.bundle.meta?.package_revision).toBe(exported.meta.package_revision);
    expect(await store.findRecordById("published")).toBeNull();
  } finally {
    sql.close();
  }
});
