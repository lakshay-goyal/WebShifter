/** One-time WhatsApp chatbot runtime: draft/publish/activate, advancing conversations through the published
 * workflow (with order-status lookups) and the idle sweep. Implements the engine's `WhatsAppConversationAutomation`
 * and re-exports the engine orchestration so chatbot callers keep one import. */
import { randomBytes, randomUUID } from "node:crypto";
import {
  advanceWhatsAppChatbotConversation,
  expireIdleWhatsAppChatbotConversation,
  resolveAuthoritativeWhatsAppOptionSelection,
  validateWhatsAppChatbotWorkflowPackage,
  type WhatsAppChatbotWorkflowPackage,
  type WhatsAppConversationState,
  type WhatsAppRuntimeSettings,
  type WhatsAppTurnResult,
  type WhatsAppWebhookEvent,
} from "./whatsapp-chatbot-workflow-engine.mjs";
import {
  createShopifyOfflineAdminGraphqlClient,
  lookupShopifyOrderStatusForWhatsApp,
  type WhatsAppOrderStatusLookupRequest,
  type WhatsAppOrderStatusLookupResult,
} from "./whatsapp-order-status-lookup.server";
import {
  recordAgentEvent,
  recordAgentEvents,
  type AgentEventInput,
} from "../agent-telemetry/agent-telemetry.server";
import { buildWhatsAppTurnTelemetry } from "../agent-telemetry/agent-telemetry-instrumentation.server";
import {
  runWithExclusiveWhatsAppWorkerLock,
  type WhatsAppConversationRecordRepository,
  type WhatsAppConversationRecordStorage,
} from "../whatsapp-engine/whatsapp-conversation-record-repository.server";
import {
  sendWhatsAppCloudApiMessage,
  type WhatsAppBusinessAccountConnection,
} from "../whatsapp-engine/whatsapp-cloud-api-client.server";
import {
  applyWhatsAppSupportInboxAction as applyEngineWhatsAppSupportInboxAction,
  processPendingWhatsAppMessages as processEngineWhatsAppMessages,
  queueWhatsAppOutgoingMessage,
  recordWhatsAppAuditEvent,
  setWhatsAppSendingEnabled,
  updateSupportQueryResolutionFromConversation,
  type WhatsAppConversationAutomation,
  type WhatsAppProcessingOptions as WhatsAppEngineProcessingOptions,
  type WhatsAppSupportConversation,
} from "../whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";

export * from "../whatsapp-engine/whatsapp-conversation-and-message-orchestration.server";

export type WhatsAppWorkflowDraft = {
  etag: string;
  bundle: WhatsAppChatbotWorkflowPackage;
};
export type PublishedWhatsAppWorkflowRevision = {
  id: string;
  bundle: WhatsAppChatbotWorkflowPackage;
  publishedAt: number;
};
export type WhatsAppOrderStatusLookup = (
  request: WhatsAppOrderStatusLookupRequest,
) => Promise<WhatsAppOrderStatusLookupResult>;
export type WhatsAppProcessingOptions = WhatsAppEngineProcessingOptions & {
  /** Injected adapter (tests); by default the offline Admin API client is used when enabled. */
  lookupOrderStatus?: WhatsAppOrderStatusLookup | null;
};
/** Run the engine, answering lookup requests through the platform adapter. */
async function advanceWhatsAppConversationWithLookups(
  bundle: WhatsAppChatbotWorkflowPackage,
  previous: WhatsAppConversationState | null,
  event: WhatsAppWebhookEvent["event"] & object,
  options: {
    revision: string;
    token: string;
    settings: WhatsAppRuntimeSettings;
    phone: string;
    lookupOrderStatus: WhatsAppOrderStatusLookup | null;
  },
): Promise<WhatsAppTurnResult> {
  const turn = {
    revision: options.revision,
    token: options.token,
    settings: options.settings,
    context: { customer_first_name: event.profileName ?? "" },
    lookups: { order_status: !!options.lookupOrderStatus },
  };
  let result = advanceWhatsAppChatbotConversation(bundle, previous, event, turn);
  const outgoing = [...result.outgoing],
    transitions = [...result.transitions];
  for (let n = 1; result.lookup && n <= 5; n++) {
    let answer: WhatsAppOrderStatusLookupResult = { outcome: "error" };
    try {
      answer = await options.lookupOrderStatus!({
        ...result.lookup.inputs,
        phone: options.phone,
      });
    } catch {
      answer = { outcome: "error" };
    }
    result = advanceWhatsAppChatbotConversation(
      bundle,
      result.conversation,
      {
        kind: "lookup_result",
        outcome: answer.outcome,
        values: answer.values ?? {},
        contact: event.contact,
        timestamp: event.timestamp,
      },
      { ...turn, token: `${options.token}_l${n}` },
    );
    outgoing.push(...result.outgoing);
    transitions.push(...result.transitions);
  }
  return { ...result, outgoing, transitions };
}
export async function saveWhatsAppWorkflowDraft(
  store: WhatsAppConversationRecordStorage,
  input: unknown,
  etag: string,
  options: { importedFrom?: string } = {},
) {
  const bundle = validateWhatsAppChatbotWorkflowPackage(input);
  const draft = await runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const current = await tx.findRecordById<WhatsAppWorkflowDraft>("draft");
      if ((current?.etag ?? "") !== etag)
        throw new Error(
          "The draft changed in another tab. Reload before saving.",
        );
      const draft = { etag: randomUUID(), bundle };
      await tx.saveRecord("draft", "draft", "", draft);
      await recordWhatsAppAuditEvent(tx, "draft.saved", "owner");
      return draft;
    }),
  );
  if (options.importedFrom)
    await recordAgentEvent({
      tenant: (store as WhatsAppConversationRecordRepository).shop,
      agent: "whatsapp",
      type: "package_imported",
      id: `whatsapp:imported:${draft.etag}`,
      package_rev: bundle.meta?.package_revision ?? null,
      attrs: { source: options.importedFrom.slice(0, 200), status: "draft" },
    });
  return draft;
}
export async function publishSavedWhatsAppWorkflowDraft(
  store: WhatsAppConversationRecordStorage,
  etag: string,
) {
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const draft = await tx.findRecordById<WhatsAppWorkflowDraft>("draft");
      if (!draft || draft.etag !== etag)
        throw new Error("Save and reload the current draft before publishing");
      const revision = {
        id: randomUUID(),
        bundle: validateWhatsAppChatbotWorkflowPackage(draft.bundle),
        publishedAt: Date.now(),
      };
      await tx.saveRecord(`revision:${revision.id}`, "revision", "", revision);
      await tx.saveRecord("published", "published", "", { id: revision.id });
      await recordWhatsAppAuditEvent(tx, "workflow.published", "owner", {
        revision: revision.id,
      });
      return revision;
    }),
  ).then(async (revision) => {
    await recordAgentEvent({
      tenant: (store as WhatsAppConversationRecordRepository).shop,
      agent: "whatsapp",
      type: "package_published",
      id: `whatsapp:published:${revision.id}`,
      workflow_id: revision.id,
      package_rev: revision.bundle.meta?.package_revision ?? revision.id,
    });
    return revision;
  });
}
/**
 * Close sessions past the 24-hour window at handlers.expired (no send) and run handlers.timeout
 * for idle bot sessions. Bounded per run with a cursor, like retention.
 */
export async function sweepIdleWhatsAppConversations(
  store: WhatsAppConversationRecordStorage,
  settings: WhatsAppRuntimeSettings,
  now = Date.now(),
  limit = 100,
) {
  const position = (await store.findRecordById<{ offset: number }>(
    "idle-cursor",
  )) ?? { offset: 0 };
  const rows = await store.listRecords<WhatsAppSupportConversation>(
    "conversation",
    undefined,
    limit,
    position.offset,
    true,
  );
  let changed = 0;
  const telemetry: AgentEventInput[] = [];
  for (const row of rows) {
    if (row.value.status !== "bot_active") continue;
    await store.runInDatabaseTransaction(async (tx) => {
      const chat = await tx.findRecordById<WhatsAppSupportConversation>(
        row.id,
      );
      if (!chat || chat.status !== "bot_active") return;
      const revision =
        await tx.findRecordById<PublishedWhatsAppWorkflowRevision>(
          `revision:${chat.revision}`,
        );
      const connection =
        await tx.findRecordById<WhatsAppBusinessAccountConnection>(
          "connection",
        );
      if (!revision) return;
      const result = expireIdleWhatsAppChatbotConversation(
        validateWhatsAppChatbotWorkflowPackage(revision.bundle),
        chat,
        { token: randomBytes(8).toString("hex"), now, settings },
      );
      if (result.conversation === chat || !result.transitions.length) return;
      const next: WhatsAppSupportConversation = {
        ...chat,
        ...result.conversation,
      };
      if (!connection?.active && result.outgoing.length) return;
      for (const outgoing of result.outgoing)
        await queueWhatsAppOutgoingMessage(
          tx,
          next,
          {
            id: `message:${randomUUID()}`,
            conversationId: chat.id,
            actor: "bot",
            body: outgoing.body,
            status: "queued",
            occurredAt: now,
            receivedAt: now,
            payload: outgoing.payload,
            epoch: outgoing.epoch,
          },
          connection!,
        );
      await tx.saveRecord(chat.id, "conversation", "", next);
      await tx.saveRecord(`transition:sweep:${randomUUID()}`, "transition", chat.id, {
        nodes: result.transitions,
        at: now,
      });
      telemetry.push(
        ...buildWhatsAppTurnTelemetry({
          shop: (tx as WhatsAppConversationRecordRepository).shop,
          eventId: `sweep:${chat.id}:${now}`,
          conversationId: chat.id,
          revision: chat.revision || "",
          packageRevision: revision.bundle.meta?.package_revision ?? null,
          customer: chat.phone || null,
          handlers: revision.bundle.graph.handlers ?? {},
          previous: chat,
          next: next,
          transitions: result.transitions,
          inbound: false,
          occurredAt: now,
          outgoing: result.outgoing.length,
        }),
      );
      await updateSupportQueryResolutionFromConversation(tx, next);
      changed++;
    });
  }
  await store.saveRecord("idle-cursor", "maintenance", "", {
    offset: rows.length < limit ? 0 : position.offset + rows.length,
  });
  await recordAgentEvents(telemetry);
  return changed;
}
async function resolveWhatsAppOrderStatusLookup(
  shop: string,
  settings: WhatsAppRuntimeSettings,
  options: WhatsAppProcessingOptions,
): Promise<WhatsAppOrderStatusLookup | null> {
  if (!settings.order_lookup_enabled) return null;
  if (options.lookupOrderStatus !== undefined) return options.lookupOrderStatus;
  let client: Awaited<
    ReturnType<typeof createShopifyOfflineAdminGraphqlClient>
  > | null = null;
  return async (request) => {
    client ??= await createShopifyOfflineAdminGraphqlClient(shop);
    return lookupShopifyOrderStatusForWhatsApp(client, request);
  };
}

const WHATSAPP_ACTIVATION_REQUIREMENT =
  "Verify credentials, subscribe the app, verify the webhook and publish a workflow first";
/** The chatbot as an engine conversation automation (contributed by one-time-plugin-integration.server.ts). */
export function createWhatsAppChatbotConversationAutomation(
  config: { lookupOrderStatus?: WhatsAppOrderStatusLookup | null } = {},
): WhatsAppConversationAutomation {
  return {
    activationRequirement: {
      isMet: async (store) => !!(await store.findRecordById("published")),
      message: WHATSAPP_ACTIVATION_REQUIREMENT,
    },
    async resumeNode(store, conversation) {
      const revision =
        await store.findRecordById<PublishedWhatsAppWorkflowRevision>(
          `revision:${conversation.revision}`,
        );
      return revision ? revision.bundle.graph.entry : null;
    },
    async startRun({ shop, settings }) {
      const lookupOrderStatus = await resolveWhatsAppOrderStatusLookup(
        shop,
        settings,
        config,
      );
      return {
        sweepIdleConversations: (store) =>
          sweepIdleWhatsAppConversations(store, settings),
        async prepareCustomerTurn(tx, { event, previous, connection }) {
          const published = await tx.findRecordById<{ id: string }>("published"),
            revisionId =
              previous && previous.status !== "closed"
                ? previous.revision
                : published?.id;
          const revision = revisionId
            ? await tx.findRecordById<PublishedWhatsAppWorkflowRevision>(
                `revision:${revisionId}`,
              )
            : null;
          return {
            revisionId: revisionId ?? "",
            selection: resolveAuthoritativeWhatsAppOptionSelection(
              revision?.bundle ?? null,
              previous,
              event.event!,
            ),
            newConversation: {
              node: revision?.bundle.graph.entry ?? "",
              locale: revision?.bundle.profile.default_language ?? "en",
            },
            // A paused workflow keeps its own STOP keywords (START waits for reactivation).
            keywords: revision
              ? { stop: revision.bundle.graph.keywords.stop, start: [] }
              : null,
            packageRevision: revision?.bundle.meta?.package_revision ?? null,
            handlers: (revision?.bundle.graph.handlers ?? {}) as Record<string, string>,
            async advance({ linking }) {
              if (!revision || !connection?.active) return null;
              return advanceWhatsAppConversationWithLookups(
                validateWhatsAppChatbotWorkflowPackage(revision.bundle),
                previous,
                linking
                  ? { ...event.event!, text: revision.bundle.graph.keywords.menu[0] }
                  : event.event!,
                {
                  revision: revision.id,
                  token: randomBytes(8).toString("hex"),
                  settings,
                  phone: event.phone ?? previous?.phone ?? "",
                  lookupOrderStatus,
                },
              );
            },
          };
        },
      };
    },
  };
}
/** Engine worker pass with the chatbot automation (explicit `automation` overrides it). */
export function processPendingWhatsAppMessages(
  store: WhatsAppConversationRecordStorage,
  shop: string,
  deliver = sendWhatsAppCloudApiMessage,
  options: WhatsAppProcessingOptions = {},
) {
  const { lookupOrderStatus, automation, ...rest } = options;
  return processEngineWhatsAppMessages(store, shop, deliver, {
    ...rest,
    automation:
      automation !== undefined
        ? automation
        : createWhatsAppChatbotConversationAutomation({ lookupOrderStatus }),
  });
}
/** Inbox actions where "resume" hands the conversation back to the pinned chatbot workflow. */
export function applyWhatsAppSupportInboxAction(
  store: WhatsAppConversationRecordStorage,
  id: string,
  action: string,
  actor: string,
  text = "",
) {
  return applyEngineWhatsAppSupportInboxAction(store, id, action, actor, text, {
    automation: createWhatsAppChatbotConversationAutomation(),
  });
}
/** Activate or pause the chatbot; activation also needs a published workflow. */
export function setWhatsAppChatbotSendingEnabled(
  store: WhatsAppConversationRecordStorage,
  active: boolean,
) {
  return setWhatsAppSendingEnabled(store, active, {
    automation: createWhatsAppChatbotConversationAutomation(),
  });
}
