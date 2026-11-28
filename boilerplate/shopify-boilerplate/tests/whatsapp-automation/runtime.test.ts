import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import fixture from "./fixture.json";
import {
  validateWhatsAppChatbotWorkflowPackage,
  advanceWhatsAppChatbotConversation,
  parseMetaWhatsAppWebhookEvents,
  resolveWhatsAppMessageDeliveryStatus,
  canSendWhatsAppCustomerServiceReply,
  type WhatsAppChatbotWorkflowPackage,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-chatbot-workflow-engine.mjs";
import {
  WhatsAppConversationRecordRepository,
  type WhatsAppConversationRecordStorage,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  saveWhatsAppWorkflowDraft,
  publishSavedWhatsAppWorkflowDraft,
  saveWhatsAppBusinessAccountConnection,
  setWhatsAppChatbotSendingEnabled,
  recordIncomingWhatsAppWebhookEvents,
  processPendingWhatsAppMessages,
  applyWhatsAppSupportInboxAction,
  eraseWhatsAppConversationAndHistory,
  buildWhatsAppConversationId,
  eraseExpiredWhatsAppConversationHistory,
  recoverInterruptedWhatsAppWorker,
  disconnectWhatsAppBusinessAccount,
  type WhatsAppSupportConversation,
  type WhatsAppConversationMessage,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server";
import {
  encryptWhatsAppCloudApiCredentials,
  decryptWhatsAppCloudApiCredentials,
  verifyMetaWhatsAppWebhookSignature,
  compareWhatsAppSecretsInConstantTime,
  type WhatsAppCloudApiCredentials,
  type WhatsAppBusinessAccountConnection,
} from "../../apps/admin/app/features/whatsapp-support/whatsapp-cloud-api-client.server";
import { createVerifiedWhatsAppWebhookRouteHandlers } from "../../apps/admin/app/features/whatsapp-support/whatsapp-webhook-request-handlers.server";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

process.env.WHATSAPP_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString("base64");
const credentials: WhatsAppCloudApiCredentials = {
  appId: "111111",
  wabaId: "222222",
  phoneId: "333333",
  apiVersion: "v27.0",
  token: "TEST_TOKEN_NO_REAL_CREDENTIALS_123",
  appSecret: "a".repeat(32),
  verifyToken: "test-verify-token",
};
const cid = (contact: string) =>
  buildWhatsAppConversationId(
    contact,
    credentials.wabaId + ":" + credentials.phoneId,
  );
const bundle = () =>
  validateWhatsAppChatbotWorkflowPackage(structuredClone(fixture));
function database() {
  const sql = new Database(":memory:");
  sql.exec(
    readFileSync(
      new URL(
        "../../apps/admin/prisma/migrations/20261122000000_whatsapp_automation/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql.exec(
    readFileSync(
      new URL(
        "../../apps/admin/prisma/migrations/20261122020000_marketing_analytics/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const statement = (parts: TemplateStringsArray) => parts.join("?");
  const adapter = {
    async $queryRaw(parts: TemplateStringsArray, ...values: unknown[]) {
      return sql
        .query(statement(parts))
        .all(...(values as (string | number)[]));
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
    other: new WhatsAppConversationRecordRepository(
      "other.myshopify.com",
      adapter as unknown as PrismaClient,
    ),
  };
}
async function configured(store: WhatsAppConversationRecordStorage) {
  const draft = await saveWhatsAppWorkflowDraft(store, bundle(), "");
  const revision = await publishSavedWhatsAppWorkflowDraft(store, draft.etag);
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
  connection.verifiedAt = Date.now();
  connection.webhookVerifiedAt = Date.now();
  connection.subscribedAt = Date.now();
  await store.saveRecord("connection", "connection", "", connection);
  await setWhatsAppChatbotSendingEnabled(store, true);
  return revision;
}
function webhook(
  id: string,
  text = "Hello",
  contact = "15550001111",
  extra: Record<string, unknown> = {},
) {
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
              messages: [
                {
                  id,
                  from: contact,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: text },
                  ...extra,
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
test("real canonical agent fixture is supported; unsupported and malformed workflows fail closed", () => {
  expect(bundle().graph.nodes.length).toBe(26);
  for (const mutate of [
    (b: WhatsAppChatbotWorkflowPackage) =>
      (b.graph.nodes.find((n) => n.id === "faq")!.next = "missing"),
    (b: WhatsAppChatbotWorkflowPackage) =>
      (b.graph.nodes.find((n) => n.id === "lookup_order")!.outcomes!.error =
        "lookup_order"),
    (b: WhatsAppChatbotWorkflowPackage) => (b.messages[0].kind = "buttons"),
    (b: WhatsAppChatbotWorkflowPackage) => (b.messages[0].body = "{{unbound}}"),
    (b: WhatsAppChatbotWorkflowPackage) =>
      (b.profile.facts[0].status = "needs_confirmation" as never),
  ]) {
    const b = bundle();
    mutate(b);
    expect(() => validateWhatsAppChatbotWorkflowPackage(b)).toThrow();
  }
});
test("client edits change published runtime behavior, while active chats remain pinned", async () => {
  const { store, sql } = database();
  try {
    const first = await configured(store);
    let sends: string[] = [];
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("first"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async (_c, p) => {
        sends.push(JSON.stringify(p));
        return "wamid.first";
      },
    );
    const draft = (await store.findRecordById<{
      etag: string;
      bundle: WhatsAppChatbotWorkflowPackage;
    }>("draft"))!;
    draft.bundle.messages.find(
      (m) => m.id === "main" && m.locale === "en",
    )!.body = "Edited by the client";
    const saved = await saveWhatsAppWorkflowDraft(
      store,
      draft.bundle,
      draft.etag,
    );
    const second = await publishSavedWhatsAppWorkflowDraft(store, saved.etag);
    expect(
      (await store.findRecordById<WhatsAppSupportConversation>(
        cid("15550001111"),
      ))!.revision,
    ).toBe(first.id);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("new-contact", "Hello", "15550002222"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async (_c, p) => {
        sends.push(JSON.stringify(p));
        return "wamid.second";
      },
    );
    expect(
      (await store.findRecordById<WhatsAppSupportConversation>(
        cid("15550002222"),
      ))!.revision,
    ).toBe(second.id);
    expect(sends[1]).toContain("Edited by the client");
  } finally {
    sql.close();
  }
});
test("draft optimistic concurrency and transaction rollback preserve client edits", async () => {
  const { store, sql } = database();
  try {
    const first = await saveWhatsAppWorkflowDraft(store, bundle(), "");
    await expect(
      saveWhatsAppWorkflowDraft(store, bundle(), "old-etag"),
    ).rejects.toThrow("changed");
    expect((await store.findRecordById<{ etag: string }>("draft"))!.etag).toBe(
      first.etag,
    );
    await expect(
      store.runInDatabaseTransaction(async (tx) => {
        await tx.saveRecord("rollback", "test", "", {
          secret: "must rollback",
        });
        throw new Error("fail");
      }),
    ).rejects.toThrow();
    expect(await store.findRecordById("rollback")).toBeNull();
  } finally {
    sql.close();
  }
});
test("tenant SQL keys isolate configuration, workflow and history", async () => {
  const { store, other, sql } = database();
  try {
    await configured(store);
    expect(await other.findRecordById("connection")).toBeNull();
    expect(await other.findRecordById("draft")).toBeNull();
    await store.saveRecord("same-id", "message", "conversation", {
      text: "private A",
    });
    await other.saveRecord("same-id", "message", "conversation", {
      text: "private B",
    });
    expect(await store.findRecordById("same-id")).toEqual({
      text: "private A",
    });
    expect(await other.findRecordById("same-id")).toEqual({
      text: "private B",
    });
  } finally {
    sql.close();
  }
});
test("encrypted credentials are tenant-bound and webhook signatures reject alterations", () => {
  const value = encryptWhatsAppCloudApiCredentials(credentials, "a");
  expect(value).not.toContain(credentials.token);
  expect(decryptWhatsAppCloudApiCredentials(value, "a")).toEqual(credentials);
  expect(() => decryptWhatsAppCloudApiCredentials(value, "b")).toThrow();
  const raw = JSON.stringify(webhook("signed")),
    signature =
      "sha256=" +
      createHmac("sha256", credentials.appSecret).update(raw).digest("hex");
  expect(
    verifyMetaWhatsAppWebhookSignature(raw, signature, credentials.appSecret),
  ).toBe(true);
  expect(
    verifyMetaWhatsAppWebhookSignature(
      raw + " ",
      signature,
      credentials.appSecret,
    ),
  ).toBe(false);
  expect(compareWhatsAppSecretsInConstantTime("é", "a")).toBe(false);
});
test("webhook deduplication prevents repeated history and replies", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    expect(
      await recordIncomingWhatsAppWebhookEvents(
        store,
        webhook("duplicate"),
        credentials,
      ),
    ).toBe(1);
    expect(
      await recordIncomingWhatsAppWebhookEvents(
        store,
        webhook("duplicate"),
        credentials,
      ),
    ).toBe(0);
    let sends = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sends++;
        return "wamid.dedupe";
      },
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sends++;
        return "wamid.unexpected";
      },
    );
    expect(sends).toBe(1);
    expect(
      (await store.listRecords("message", cid("15550001111"))).length,
    ).toBe(2);
  } finally {
    sql.close();
  }
});
test("username-only inbound customers are supported with recipient BSUID payloads", () => {
  const body = webhook("bsuid", "Hello", "15550001111", {
    from: undefined,
    from_user_id: "IN.User123",
  });
  const events = parseMetaWhatsAppWebhookEvents(
    body,
    credentials.wabaId,
    credentials.phoneId,
  );
  expect(events[0].contact).toBe("IN.User123");
  const result = advanceWhatsAppChatbotConversation(
    bundle(),
    null,
    events[0].event!,
    {
      revision: "v1",
      token: "a",
    },
  );
  expect(result.outgoing[0].payload.recipient).toBe("IN.User123");
  expect(result.outgoing[0].payload.to).toBeUndefined();
});
test("webhook account and phone substitution is rejected", () => {
  expect(() =>
    parseMetaWhatsAppWebhookEvents(
      webhook("wrong"),
      "999999",
      credentials.phoneId,
    ),
  ).toThrow("account mismatch");
  expect(() =>
    parseMetaWhatsAppWebhookEvents(
      webhook("wrong"),
      credentials.wabaId,
      "999999",
    ),
  ).toThrow("phone mismatch");
});
test("choice IDs bind to the current prompt, independent of dictionary order", () => {
  const b = bundle();
  b.messages.find((m) => m.id === "main" && m.locale === "en")!.labels =
    Object.fromEntries(Object.entries(b.messages[0].labels).reverse());
  const first = advanceWhatsAppChatbotConversation(
    validateWhatsAppChatbotWorkflowPackage(b),
    null,
    {
      kind: "text",
      text: "hello",
      contact: "15550001111",
      timestamp: Date.now(),
    },
    { revision: "v1", token: "fresh" },
  );
  const rows = first.outgoing[0].payload.interactive!.action.sections![0].rows;
  expect(rows[0].title).toBe("App/account help");
  const selected = advanceWhatsAppChatbotConversation(
    b,
    first.conversation,
    {
      kind: "choice",
      choice: rows[0].id,
      contact: "15550001111",
      timestamp: Date.now(),
    },
    { revision: "v1", token: "next" },
  );
  expect(selected.conversation.node).toBe("account_menu");
  const old = advanceWhatsAppChatbotConversation(
    b,
    selected.conversation,
    {
      kind: "choice",
      choice: rows[0].id,
      contact: "15550001111",
      timestamp: Date.now(),
    },
    { revision: "v1", token: "third" },
  );
  expect(old.conversation.node).toBe("unknown");
});
test("human takeover cancels queued bot replies and retains both sides of history", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("inbox"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.open",
    );
    const id = cid("15550001111");
    await applyWhatsAppSupportInboxAction(store, id, "takeover", "owner-1");
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("follow-up", "A question"),
      credentials,
    );
    let sent = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sent++;
        return "wamid.should-not";
      },
    );
    expect(sent).toBe(0);
    await applyWhatsAppSupportInboxAction(
      store,
      id,
      "reply",
      "owner-1",
      "We can help.",
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sent++;
        return "wamid.human";
      },
    );
    expect(sent).toBe(1);
    expect(
      (
        await store.listRecords<WhatsAppConversationMessage>("message", id)
      ).some((r) => r.value.actor === "human"),
    ).toBe(true);
  } finally {
    sql.close();
  }
});
test("the service window is checked again when the queued reply is dispatched", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("expiry"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.start",
    );
    const id = cid("15550001111");
    await applyWhatsAppSupportInboxAction(store, id, "takeover", "owner");
    await applyWhatsAppSupportInboxAction(
      store,
      id,
      "reply",
      "owner",
      "Queued before expiry",
    );
    const c = (await store.findRecordById<WhatsAppSupportConversation>(id))!;
    c.lastCustomerAt = Date.now() - 86_400_000;
    await store.saveRecord(id, "conversation", "", c);
    let sent = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sent++;
        return "should-not-send";
      },
    );
    expect(sent).toBe(0);
    expect(canSendWhatsAppCustomerServiceReply(c)).toBe(false);
  } finally {
    sql.close();
  }
});
test("STOP suppresses replies during human ownership and cannot be resumed", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("open"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.one",
    );
    const id = cid("15550001111");
    await applyWhatsAppSupportInboxAction(store, id, "takeover", "owner");
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("stop", "STOP"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        throw new Error("No STOP send permitted");
      },
    );
    expect(
      (await store.findRecordById<WhatsAppSupportConversation>(id))!.status,
    ).toBe("suppressed");
    await expect(
      applyWhatsAppSupportInboxAction(store, id, "resume", "owner"),
    ).rejects.toThrow("opted-out");
  } finally {
    sql.close();
  }
});
test("ambiguous delivery is held, and worker recovery never resends it", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("timeout"),
      credentials,
    );
    let attempts = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        attempts++;
        throw new Error("network timeout");
      },
    );
    await recoverInterruptedWhatsAppWorker(store);
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        attempts++;
        return "not-again";
      },
    );
    expect(attempts).toBe(1);
    expect((await store.listRecords("outbox", "held")).length).toBe(1);
  } finally {
    sql.close();
  }
});
test("erasure removes history and payloads while keeping content-free retry tombstones", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    const body = webhook("erase-me", "Personal support issue");
    await recordIncomingWhatsAppWebhookEvents(store, body, credentials);
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.erase",
    );
    const id = cid("15550001111");
    await eraseWhatsAppConversationAndHistory(store, id);
    expect(await store.findRecordById(id)).toBeNull();
    expect((await store.listRecords("message", id)).length).toBe(0);
    expect((await store.listRecords("outbox")).length).toBe(0);
    expect(JSON.stringify(await store.listRecords("inbound"))).not.toContain(
      "Personal support issue",
    );
    expect(
      await recordIncomingWhatsAppWebhookEvents(store, body, credentials),
    ).toBe(0);
  } finally {
    sql.close();
  }
});
test("configured retention erases expired conversations even after disconnect", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("old"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.old",
    );
    const id = cid("15550001111"),
      chat = (await store.findRecordById<WhatsAppSupportConversation>(id))!;
    chat.lastCustomerAt = Date.now() - 31 * 86_400_000;
    await store.saveRecord(id, "conversation", "", chat);
    await disconnectWhatsAppBusinessAccount(store);
    await eraseExpiredWhatsAppConversationHistory(store);
    expect(await store.findRecordById(id)).toBeNull();
  } finally {
    sql.close();
  }
});
test("delivery receipts never downgrade read messages", () => {
  expect(resolveWhatsAppMessageDeliveryStatus("read", "delivered")).toBe(
    "read",
  );
  expect(resolveWhatsAppMessageDeliveryStatus("accepted", "failed")).toBe(
    "failed",
  );
  expect(resolveWhatsAppMessageDeliveryStatus("failed", "delivered")).toBe(
    "delivered",
  );
});
test("real webhook handlers reject bad signatures/tokens and return exact valid challenges", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    const handlers = createVerifiedWhatsAppWebhookRouteHandlers(() => store, {
        inline: "off",
      }),
      params = { shop: "client.myshopify.com" };
    const request = new Request(
      "https://local.test/api/whatsapp/client.myshopify.com?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=12345",
    );
    const challenge = await handlers.loader({
      request,
      params,
    } as unknown as LoaderFunctionArgs);
    expect(challenge.status).toBe(200);
    expect(await challenge.text()).toBe("12345");
    const wrong = await handlers.loader({
      request: new Request(
        "https://local.test/api/whatsapp/client.myshopify.com?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345",
      ),
      params,
    } as unknown as LoaderFunctionArgs);
    expect(wrong.status).toBe(403);
    const raw = JSON.stringify(webhook("handler"));
    const send = (signature: string) =>
      handlers.action({
        params,
        request: new Request(
          "https://local.test/api/whatsapp/client.myshopify.com",
          {
            method: "POST",
            body: raw,
            headers: { "x-hub-signature-256": signature },
          },
        ),
      } as unknown as ActionFunctionArgs);
    expect((await send("sha256=" + "0".repeat(64))).status).toBe(403);
    expect(
      (
        await send(
          "sha256=" +
            createHmac("sha256", credentials.appSecret)
              .update(raw)
              .digest("hex"),
        )
      ).status,
    ).toBe(200);
    expect((await store.listRecords("inbound", "pending")).length).toBe(1);
  } finally {
    sql.close();
  }
});
test("shop erasure during an in-flight send cannot resurrect local message data", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("in-flight-erase"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        await store.deleteAllShopRecords();
        return "wamid.accepted-before-erasure";
      },
    );
    expect(await store.findRecordById("connection")).toBeNull();
    expect(await store.listRecords("message")).toEqual([]);
    expect(await store.listRecords("outbox")).toEqual([]);
  } finally {
    sql.close();
  }
});
test("unmatched provider receipts cannot starve customer messages", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await store.insertRecordIfMissing(
      "unmatched-status",
      "inbound",
      "pending",
      {
        kind: "status",
        id: "unknown",
        providerId: "wamid.external",
        status: "read",
        timestamp: Date.now(),
      },
    );
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("after-unknown-status"),
      credentials,
    );
    let sent = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sent++;
        return "wamid.normal";
      },
    );
    expect(sent).toBe(1);
    expect((await store.listRecords("inbound", "unmatched")).length).toBe(1);
  } finally {
    sql.close();
  }
});
test("a human can queue a reply and resolve the query before the worker dispatches", async () => {
  const { store, sql } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("close-after-reply"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "wamid.open",
    );
    const id = cid("15550001111");
    await applyWhatsAppSupportInboxAction(store, id, "takeover", "owner");
    await applyWhatsAppSupportInboxAction(
      store,
      id,
      "reply",
      "owner",
      "Here is the answer.",
    );
    await applyWhatsAppSupportInboxAction(
      store,
      id,
      "resolve",
      "owner",
      "Answered",
    );
    let sent = 0;
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        sent++;
        return "wamid.final-human";
      },
    );
    expect(sent).toBe(1);
    expect(
      (await store.listRecords<{ status: string }>("query", id)).every(
        (q) => q.value.status === "resolved",
      ),
    ).toBe(true);
  } finally {
    sql.close();
  }
});
test("reopened sessions keep a monotonic generation so old queued prompts cannot revive", () => {
  const b = bundle(),
    now = Date.now(),
    event = {
      kind: "text",
      text: "Hello",
      contact: "15550001111",
      timestamp: now,
    };
  const first = advanceWhatsAppChatbotConversation(b, null, event, {
    revision: "v1",
    token: "first",
  });
  const end = advanceWhatsAppChatbotConversation(
    b,
    first.conversation,
    { ...event, kind: "choice", choice: `${first.conversation.choiceToken}:7` },
    { revision: "v1", token: "end" },
  );
  expect(end.conversation.status).toBe("closed");
  const reopened = advanceWhatsAppChatbotConversation(
    b,
    end.conversation,
    event,
    {
      revision: "v2",
      token: "new",
    },
  );
  expect(reopened.conversation.epoch).toBeGreaterThan(end.conversation.epoch);
  expect(reopened.conversation.revision).toBe("v2");
});
test("late messages preserve a closed session while late opt-outs are still honored", () => {
  const b = bundle(),
    now = Date.now(),
    event = {
      kind: "text",
      text: "Hello",
      contact: "15550001111",
      timestamp: now,
    };
  const first = advanceWhatsAppChatbotConversation(b, null, event, {
    revision: "v1",
    token: "start",
  });
  const end = advanceWhatsAppChatbotConversation(
    b,
    first.conversation,
    { ...event, kind: "choice", choice: `${first.conversation.choiceToken}:7` },
    { revision: "v1", token: "end" },
  );
  const late = advanceWhatsAppChatbotConversation(
    b,
    end.conversation,
    { ...event, timestamp: now - 1000 },
    { revision: "v2", token: "late" },
  );
  expect(late.conversation.status).toBe("closed");
  expect(late.outgoing).toEqual([]);
  expect(late.conversation.revision).toBe("v1");
  const stop = advanceWhatsAppChatbotConversation(
    b,
    end.conversation,
    { ...event, text: "STOP", timestamp: now - 1000 },
    { revision: "v2", token: "stop" },
  );
  expect(stop.conversation.status).toBe("suppressed");
  // Runtime v2: one opt-out confirmation, then suppression.
  expect(stop.outgoing.map((o) => o.purpose)).toEqual([
    "opt_out_confirmation",
  ]);
  const again = advanceWhatsAppChatbotConversation(
    b,
    stop.conversation,
    { ...event, text: "STOP", timestamp: now + 1000 },
    { revision: "v2", token: "stop2" },
  );
  expect(again.outgoing).toEqual([]);
});
test("publishing rejects a human fallback that depends on unavailable runtime values", () => {
  const b = bundle(),
    human = b.messages.find((m) => m.id === "human" && m.locale === "en")!;
  human.body = "Contact {{missing}}";
  human.variables = [
    {
      name: "missing",
      source: "runtime",
      runtime_key: "unknown.field",
      max_length: 80,
      sensitive: false,
    },
  ];
  expect(() => validateWhatsAppChatbotWorkflowPackage(b)).toThrow(
    "Human handoff",
  );
});

test("real button/list callback keeps authoritative option, source, destination and invalid selection history", async () => {
  const { sql, store } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("selection-start"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "prompt-1",
    );
    const chat = (await store.findRecordById<WhatsAppSupportConversation>(
        cid("15550001111"),
      ))!,
      node = bundle().graph.nodes.find((n) => n.id === chat.node)!;
    const copy = bundle().messages.find(
      (m) => m.id === node.message_id && m.locale === chat.locale,
    )!;
    const wire = `${chat.choiceToken}:0`;
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("actual-selection", "", "15550001111", {
        type: "interactive",
        text: undefined,
        context: { id: "prompt-1" },
        interactive: { list_reply: { id: wire, title: "Untrusted title" } },
      }),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "prompt-2",
    );
    const message = (
      await store.listRecords<WhatsAppConversationMessage>("message", chat.id)
    ).find((r) => r.value.providerId === "actual-selection")!.value;
    expect(message.body).toBe(copy.labels[node.options![0].id]);
    expect(message.body).not.toBe("[interactive]");
    expect(message.selection?.optionId).toBe(node.options![0].id);
    expect(message.selection?.sourceNode).toBe(chat.node);
    expect(message.selection?.destination).toBe(node.options![0].to);
    const interactions = await store.listRecords<any>("interaction", chat.id);
    expect(
      interactions.some((r) => r.value.selection?.contextId === "prompt-1"),
    ).toBe(true);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("stale-selection", "", "15550001111", {
        type: "interactive",
        text: undefined,
        interactive: { list_reply: { id: wire } },
      }),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "prompt-3",
    );
    expect(
      (
        await store.listRecords<WhatsAppConversationMessage>("message", chat.id)
      ).find((r) => r.value.providerId === "stale-selection")?.value.selection
        ?.accepted,
    ).toBe(false);
  } finally {
    sql.close();
  }
});

test("approved campaigns require consent and review, can send templates after the service window, and cannot bypass STOP", async () => {
  const {
    recordWhatsAppMarketingConsent: recordConsent,
    createApprovedWhatsAppCampaignReview: reviewCampaign,
    compileApprovedWhatsAppTextTemplate: compileTemplate,
  } = await import("../../apps/admin/app/features/whatsapp-support/approved-whatsapp-template-campaigns.server");
  const { queueReviewedWhatsAppTemplateCampaign: queueCampaign } =
    await import("../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server");
  const { sql, store } = database();
  try {
    await configured(store);
    await recordIncomingWhatsAppWebhookEvents(
      store,
      webhook("campaign-start"),
      credentials,
    );
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => "campaign-prompt",
    );
    const id = cid("15550001111"),
      chat = (await store.findRecordById<WhatsAppSupportConversation>(id))!;
    chat.lastCustomerAt = Date.now() - 2 * 86400000;
    await store.saveRecord(id, "conversation", "", chat);
    const template = {
      id: "900001",
      name: "marketing_notice",
      language: "en_US",
      status: "APPROVED",
      category: "MARKETING",
      components: [
        { type: "BODY", text: "Hello {{1}}, this is your requested update." },
      ],
    };
    const lookup = async () => ({ data: [template] });
    const input = {
      name: "marketing_notice",
      language: "en_US",
      body: ["Sam"],
      header: "",
      recipients: [id],
    };
    await expect(
      reviewCampaign(store, input, "owner", lookup as any),
    ).rejects.toThrow("consent");
    await recordConsent(
      store,
      id,
      true,
      "Customer opted in through the account form",
      "owner",
    );
    const review = await reviewCampaign(store, input, "owner", lookup as any);
    expect(review.body).toContain("Hello Sam");
    await queueCampaign(store, review.id, "owner");
    await queueCampaign(store, review.id, "owner");
    expect((await store.listRecords("outbox", "pending")).length).toBe(1);
    const sent: any[] = [];
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async (_credentials, payload) => {
        sent.push(payload);
        return "campaign-provider";
      },
    );
    expect(sent[0].type).toBe("template");
    expect(() =>
      compileTemplate({ ...template, status: "PENDING" }, ["Sam"]),
    ).toThrow();
    const second = await reviewCampaign(store, input, "owner", lookup as any);
    await queueCampaign(store, second.id, "owner");
    chat.status = "suppressed";
    await store.saveRecord(id, "conversation", "", chat);
    await processPendingWhatsAppMessages(
      store,
      "client.myshopify.com",
      async () => {
        throw Error("Suppressed customer must not be sent a campaign");
      },
    );
    expect(
      (await store.listRecords<any>("outbox", "done")).some(
        (r) => r.value.state === "cancelled",
      ),
    ).toBe(true);
    await expect(
      recordConsent(store, id, true, "Owner checked a box", "owner"),
    ).rejects.toThrow("STOP");
  } finally {
    sql.close();
  }
});

test('Premium marketing ownership blocks the native campaign queue under the existing worker lock',async()=>{
 const {store,sql}=database();
 try{
  await store.saveRecord('premium:settings','premium-settings','',{enabled:true});
  const {queueReviewedWhatsAppTemplateCampaign}=await import('../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server');
  await expect(queueReviewedWhatsAppTemplateCampaign(store,'unreviewed','owner')).rejects.toThrow('Premium owns marketing outreach');
 }finally{sql.close();}
});
