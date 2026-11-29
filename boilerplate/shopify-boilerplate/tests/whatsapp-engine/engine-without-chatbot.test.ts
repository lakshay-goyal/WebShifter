/** The tier-neutral WhatsApp engine works with no chatbot (premium clients have no whatsapp-support folder). */
import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, readFileSync } from "node:fs";
import type { PrismaClient } from "@prisma/client";
import { WhatsAppConversationRecordRepository } from "../../apps/admin/app/features/whatsapp-engine/whatsapp-conversation-record-repository.server";
import {
  applyWhatsAppSupportInboxAction,
  buildWhatsAppConversationId,
  processPendingWhatsAppMessages,
  recordIncomingWhatsAppWebhookEvents,
  saveWhatsAppBusinessAccountConnection,
  setWhatsAppSendingEnabled,
  type WhatsAppConversationMessage,
  type WhatsAppSupportConversation,
} from "../../apps/admin/app/features/whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";
import type {
  WhatsAppBusinessAccountConnection,
  WhatsAppCloudApiCredentials,
} from "../../apps/admin/app/features/whatsapp-engine/whatsapp-cloud-api-client.server";
import type { WhatsAppCloudApiMessagePayload } from "../../apps/admin/app/features/whatsapp-engine/whatsapp-cloud-messaging.mjs";
import { registerOptionalPluginLifecycleHooks } from "../../apps/admin/app/lib/optional-plugin-hooks.server";

process.env.WHATSAPP_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString("base64");
const shop = "client.myshopify.com";
const credentials: WhatsAppCloudApiCredentials = {
  appId: "111111",
  wabaId: "222222",
  phoneId: "333333",
  apiVersion: "v27.0",
  token: "TEST_TOKEN_NO_REAL_CREDENTIALS_123",
  appSecret: "a".repeat(32),
  verifyToken: "test-verify-token",
};
const contact = "15550001111";
const conversationId = buildWhatsAppConversationId(
  contact,
  `${credentials.wabaId}:${credentials.phoneId}`,
);
const noAutomation = { automation: null } as const;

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
      shop,
      adapter as unknown as PrismaClient,
    ),
  };
}
async function connect(store: WhatsAppConversationRecordRepository) {
  await saveWhatsAppBusinessAccountConnection(store, shop, credentials, 30);
  const connection =
    (await store.findRecordById<WhatsAppBusinessAccountConnection>("connection"))!;
  connection.verifiedAt = Date.now();
  connection.webhookVerifiedAt = Date.now();
  connection.subscribedAt = Date.now();
  await store.saveRecord("connection", "connection", "", connection);
}
let messageCounter = 0;
function webhook(text: string) {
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
                  id: `wamid.engine-${++messageCounter}`,
                  from: contact,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
async function receive(
  store: WhatsAppConversationRecordRepository,
  text: string,
  deliver: (c: WhatsAppCloudApiCredentials, p: WhatsAppCloudApiMessagePayload) => Promise<string>,
) {
  await recordIncomingWhatsAppWebhookEvents(store, webhook(text), credentials);
  await processPendingWhatsAppMessages(store, shop, deliver, noAutomation);
  return (await store.findRecordById<WhatsAppSupportConversation>(conversationId))!;
}

test("without a chatbot: inbox, human reply via the worker, STOP and START", async () => {
  const { store, sql } = database();
  try {
    await connect(store);
    // Sending can be turned on without a published workflow when no automation is installed.
    await setWhatsAppSendingEnabled(store, true, noAutomation);
    const sent: WhatsAppCloudApiMessagePayload[] = [];
    const deliver = async (_c: WhatsAppCloudApiCredentials, payload: WhatsAppCloudApiMessagePayload) => {
      sent.push(payload);
      return `wamid.out-${sent.length}`;
    };

    let chat = await receive(store, "Hello, where is my parcel?", deliver);
    expect(chat.status).toBe("waiting_for_human");
    expect(chat.revision).toBe("");
    expect(sent).toHaveLength(0);
    const inbound = await store.listRecords<WhatsAppConversationMessage>(
      "message",
      conversationId,
    );
    expect(inbound.map((m) => m.value.body)).toEqual(["Hello, where is my parcel?"]);

    await applyWhatsAppSupportInboxAction(store, conversationId, "takeover", "agent-1", "", noAutomation);
    await applyWhatsAppSupportInboxAction(store, conversationId, "reply", "agent-1", "It ships today.", noAutomation);
    await expect(
      applyWhatsAppSupportInboxAction(store, conversationId, "resume", "agent-1", "", noAutomation),
    ).rejects.toThrow("Pinned workflow missing");
    const result = await processPendingWhatsAppMessages(store, shop, deliver, noAutomation);
    expect(result.accepted).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(contact);
    expect(sent[0].text?.body).toBe("It ships today.");
    const reply = (
      await store.listRecords<WhatsAppConversationMessage>("message", conversationId)
    ).find((m) => m.value.actor === "human")!;
    expect(reply.value.status).toBe("accepted");

    await applyWhatsAppSupportInboxAction(store, conversationId, "resolve", "agent-1", "", noAutomation);
    chat = await receive(store, " STOP ", deliver);
    expect(chat.status).toBe("suppressed");
    expect(chat.resolution).toBe("opted_out");
    expect(chat.consent?.status).toBe("opted_out");
    expect(await store.listRecords("consent-evidence", conversationId)).toHaveLength(1);

    chat = await receive(store, "Are you there?", deliver);
    expect(chat.status).toBe("suppressed");

    chat = await receive(store, "start", deliver);
    expect(chat.status).toBe("waiting_for_human");
    expect(chat.consent?.status).toBe("opted_in");
    expect(await store.listRecords("consent-evidence", conversationId)).toHaveLength(2);
    expect(sent).toHaveLength(1);
  } finally {
    sql.close();
  }
});

// One-time clients only: a premium client has no whatsapp-support folder.
const chatbotIntegration = new URL(
  "../../apps/admin/app/features/whatsapp-support/one-time-plugin-integration.server.ts",
  import.meta.url,
);
test.skipIf(!existsSync(chatbotIntegration))("an installed automation hook adds its activation requirement", async () => {
  const { store, sql } = database();
  const unregister = registerOptionalPluginLifecycleHooks(
    await import(chatbotIntegration.href),
  );
  try {
    await connect(store);
    await expect(setWhatsAppSendingEnabled(store, true)).rejects.toThrow(
      "publish a workflow first",
    );
    await setWhatsAppSendingEnabled(store, true, noAutomation);
    expect(
      (await store.findRecordById<WhatsAppBusinessAccountConnection>("connection"))!.active,
    ).toBe(true);
  } finally {
    unregister();
    sql.close();
  }
});
