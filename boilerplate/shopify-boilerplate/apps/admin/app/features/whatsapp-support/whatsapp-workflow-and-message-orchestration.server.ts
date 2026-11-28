/** Coordinate published chatbot revisions, verified inbound events, durable outbound messages, support actions and erasure. */
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { verifyAndConsumeWhatsAppAccountLinkCode } from "../marketing-history/whatsapp-customer-account-linking.server";
import { WhatsAppConversationRecordRepository } from "./whatsapp-conversation-record-repository.server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  advanceWhatsAppChatbotConversation,
  expireIdleWhatsAppChatbotConversation,
  normalizeWhatsAppRuntimeSettings,
  type WhatsAppRuntimeSettings,
  type WhatsAppTurnResult,
  resolveAuthoritativeWhatsAppOptionSelection,
  type WhatsAppChatbotOptionSelection,
  canSendWhatsAppCustomerServiceReply,
  resolveWhatsAppMessageDeliveryStatus,
  parseMetaWhatsAppWebhookEvents,
  validateWhatsAppChatbotWorkflowPackage,
  buildWhatsAppCloudApiMessagePayload,
  redactSensitiveWhatsAppCustomerText,
  type WhatsAppChatbotWorkflowPackage,
  type WhatsAppConversationState,
  type WhatsAppWebhookEvent,
  type WhatsAppCloudApiMessagePayload,
} from "./whatsapp-chatbot-workflow-engine.mjs";
import {
  runWithExclusiveWhatsAppWorkerLock,
  type WhatsAppConversationRecordStorage,
} from "./whatsapp-conversation-record-repository.server";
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
  decryptWhatsAppCloudApiCredentials,
  encryptWhatsAppCloudApiCredentials,
  sendWhatsAppCloudApiMessage,
  type WhatsAppBusinessAccountConnection,
  type WhatsAppCloudApiCredentials,
} from "./whatsapp-cloud-api-client.server";

export const hashWhatsAppRecordIdentifier = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const buildWhatsAppConversationId = (contact: string, account = "") =>
  `conversation:${hashWhatsAppRecordIdentifier(account ? `${account}:${contact}` : contact)}`;
export type WhatsAppWorkflowDraft = {
  etag: string;
  bundle: WhatsAppChatbotWorkflowPackage;
};
export type PublishedWhatsAppWorkflowRevision = {
  id: string;
  bundle: WhatsAppChatbotWorkflowPackage;
  publishedAt: number;
};
export type WhatsAppSupportConversation = WhatsAppConversationState & {
  id: string;
  account: string;
  contact: string;
  phone: string;
  userId: string;
};
export type WhatsAppConversationMessage = {
  id: string;
  conversationId: string;
  actor: "customer" | "bot" | "human";
  agentId?: string;
  body: string;
  status: string;
  providerId?: string;
  occurredAt: number;
  receivedAt: number;
  payload?: WhatsAppCloudApiMessagePayload;
  epoch?: number;
  templateName?: string;
  templateLanguage?: string;
  campaignId?: string;
  error?: string;
  selection?: WhatsAppChatbotOptionSelection | null;
  kind?: string;
  metadata?: unknown;
  purpose?: string;
};
type Outbox = {
  purpose?: string;
  campaignId?: string;
  messageId: string;
  conversationId: string;
  actor: "bot" | "human";
  epoch: number;
  generation: string;
  state: "queued" | "sending" | "accepted" | "held" | "cancelled";
  payload: WhatsAppCloudApiMessagePayload;
  createdAt: number;
  sequence: number;
};
export async function recordWhatsAppAuditEvent(
  store: WhatsAppConversationRecordStorage,
  action: string,
  actor: string,
  details: Record<string, unknown> = {},
) {
  await store.saveRecord(`audit:${randomUUID()}`, "audit", "", {
    action,
    actor,
    details,
    at: Date.now(),
  });
}
/** Client-entered runtime settings (business hours, timeout, STOP/START, order lookup). */
export async function loadWhatsAppRuntimeSettings(
  store: WhatsAppConversationRecordStorage,
): Promise<WhatsAppRuntimeSettings> {
  const saved = await store.findRecordById<Partial<WhatsAppRuntimeSettings>>(
    "runtime-settings",
  );
  try {
    return normalizeWhatsAppRuntimeSettings(saved ?? {});
  } catch {
    return normalizeWhatsAppRuntimeSettings({});
  }
}
export async function saveWhatsAppRuntimeSettings(
  store: WhatsAppConversationRecordStorage,
  input: Partial<WhatsAppRuntimeSettings>,
) {
  const settings = normalizeWhatsAppRuntimeSettings(input);
  await store.runInDatabaseTransaction(async (tx) => {
    await tx.saveRecord("runtime-settings", "settings", "", settings);
    await recordWhatsAppAuditEvent(tx, "settings.saved", "owner");
  });
  return settings;
}
export type WhatsAppOrderStatusLookup = (
  request: WhatsAppOrderStatusLookupRequest,
) => Promise<WhatsAppOrderStatusLookupResult>;
export type WhatsAppProcessingOptions = {
  /** Injected adapter (tests); by default the offline Admin API client is used when enabled. */
  lookupOrderStatus?: WhatsAppOrderStatusLookup | null;
  /** Run the idle/expiry sweep (default true; the inline webhook pass skips it). */
  sweep?: boolean;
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
async function recordWhatsAppConsentEvidence(
  store: WhatsAppConversationRecordStorage,
  conversationId: string,
  eventId: string,
  previous: WhatsAppConversationState | null,
  next: WhatsAppConversationState,
) {
  const before = previous?.consent,
    after = next.consent;
  if (!after || (before?.status === after.status && before?.at === after.at))
    return;
  await store.saveRecord(
    `consent-evidence:${hashWhatsAppRecordIdentifier(eventId)}`,
    "consent-evidence",
    conversationId,
    { ...after, eventId, channel: "whatsapp", recordedAt: Date.now() },
  );
}
async function updateSupportQueryResolutionFromConversation(
  store: WhatsAppConversationRecordStorage,
  chat: WhatsAppSupportConversation,
) {
  let offset = 0;
  for (;;) {
    const rows = await store.listRecords<{
      status: string;
      resolution: string;
      assignedTo: string;
    }>("query", chat.id, 1000, offset);
    for (const row of rows)
      if (row.value.status === "open") {
        row.value.assignedTo = chat.assignedTo;
        if (["closed", "suppressed"].includes(chat.status)) {
          row.value.status = "resolved";
          row.value.resolution = chat.resolution;
        }
        await store.saveRecord(row.id, "query", chat.id, row.value);
      }
    if (rows.length < 1000) break;
    offset += rows.length;
  }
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
export async function saveWhatsAppBusinessAccountConnection(
  store: WhatsAppConversationRecordStorage,
  shop: string,
  credentials: WhatsAppCloudApiCredentials,
  retentionDays: number,
) {
  if (
    !Number.isInteger(retentionDays) ||
    retentionDays < 1 ||
    retentionDays > 3650
  )
    throw new Error(
      "Choose a confirmed retention period between 1 and 3650 days",
    );
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const connection: WhatsAppBusinessAccountConnection = {
        credentials: encryptWhatsAppCloudApiCredentials(credentials, shop),
        accountKey: `${credentials.wabaId}:${credentials.phoneId}`,
        active: false,
        verifiedAt: 0,
        webhookVerifiedAt: 0,
        subscribedAt: 0,
        retentionDays,
        phoneLabel: "",
        generation: randomUUID(),
      };
      await tx.saveRecord("connection", "connection", "", connection);
      await tx.saveRecord("preferences", "preferences", "", { retentionDays });
      await recordWhatsAppAuditEvent(tx, "connection.saved", "owner");
      return connection;
    }),
  );
}
export async function setWhatsAppChatbotSendingEnabled(
  store: WhatsAppConversationRecordStorage,
  active: boolean,
) {
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const c =
        await tx.findRecordById<WhatsAppBusinessAccountConnection>(
          "connection",
        );
      if (!c) throw new Error("Save a WhatsApp connection first");
      if (
        active &&
        (!c.verifiedAt ||
          !c.webhookVerifiedAt ||
          !c.subscribedAt ||
          !(await tx.findRecordById("published")))
      )
        throw new Error(
          "Verify credentials, subscribe the app, verify the webhook and publish a workflow first",
        );
      c.active = active;
      await tx.saveRecord("connection", "connection", "", c);
      await recordWhatsAppAuditEvent(
        tx,
        active ? "bot.activated" : "bot.paused",
        "owner",
      );
    }),
  );
}
export async function recordIncomingWhatsAppWebhookEvents(
  store: WhatsAppConversationRecordStorage,
  body: unknown,
  c: WhatsAppCloudApiCredentials,
) {
  const events = parseMetaWhatsAppWebhookEvents(body, c.wabaId, c.phoneId);
  return store.runInDatabaseTransaction(async (tx) => {
    const connection =
      await tx.findRecordById<WhatsAppBusinessAccountConnection>("connection");
    if (!connection || connection.accountKey !== `${c.wabaId}:${c.phoneId}`)
      throw new Error("Connection changed before webhook persistence");
    let count = 0;
    for (const event of events) {
      const erased = event.contact
        ? await tx.findRecordById<{ at: number }>(
            `erased:${buildWhatsAppConversationId(event.contact, event.account)}`,
          )
        : null;
      const stale =
        event.timestamp < Date.now() - 7 * 86_400_000 ||
        (erased && event.timestamp <= erased.at);
      if (
        await tx.insertRecordIfMissing(
          `inbound:${hashWhatsAppRecordIdentifier(event.id)}`,
          "inbound",
          stale ? "done" : "pending",
          stale
            ? { id: event.id, kind: "deleted", timestamp: event.timestamp }
            : event,
        )
      )
        count++;
    }
    return count;
  });
}
async function queueWhatsAppOutgoingMessage(
  store: WhatsAppConversationRecordStorage,
  chat: WhatsAppSupportConversation,
  message: WhatsAppConversationMessage,
  connection: WhatsAppBusinessAccountConnection,
) {
  const counter = (await store.findRecordById<{ value: number }>(
    "sequence",
  )) ?? {
    value: 0,
  };
  counter.value++;
  await store.saveRecord("sequence", "sequence", "", counter);
  await store.saveRecord(message.id, "message", chat.id, message);
  const job: Outbox = {
    ...(message.purpose ? { purpose: message.purpose } : {}),
    campaignId: message.campaignId,
    messageId: message.id,
    conversationId: chat.id,
    actor: message.actor as "bot" | "human",
    epoch: chat.epoch,
    generation: connection.generation,
    state: "queued",
    payload: message.payload!,
    createdAt: Date.now(),
    sequence: counter.value,
  };
  await store.saveRecord(`outbox:${message.id}`, "outbox", "pending", job);
}
async function processIncomingWhatsAppCustomerEvent(
  store: WhatsAppConversationRecordStorage,
  key: string,
  event: WhatsAppWebhookEvent,
  settings: WhatsAppRuntimeSettings,
  lookupOrderStatus: WhatsAppOrderStatusLookup | null,
) {
  // Telemetry is collected inside the transaction and written after commit (one SQLite writer at a time).
  const telemetry: AgentEventInput[] = [];
  await store.runInDatabaseTransaction(async (tx) => {
    if (event.kind === "status") {
      const map = await tx.findRecordById<{ messageId: string }>(
        `provider:${hashWhatsAppRecordIdentifier(event.providerId!)}`,
      );
      if (!map) {
        await tx.saveRecord(key, "inbound", "unmatched", event);
        return;
      } // Unknown provider activity must never block customer messages.
      const message = await tx.findRecordById<WhatsAppConversationMessage>(
        map.messageId,
      );
      if (message) {
        message.status = resolveWhatsAppMessageDeliveryStatus(
          message.status,
          event.status!,
        );
        if (event.errorCode) message.error = `Meta error ${event.errorCode}`;
        await tx.saveRecord(
          message.id,
          "message",
          message.conversationId,
          message,
        );
        await tx.saveRecord(
          `status:${hashWhatsAppRecordIdentifier(event.id)}`,
          "status",
          message.conversationId,
          {
            status: event.status,
            occurredAt: event.timestamp,
            providerId: event.providerId,
            errorCode: event.errorCode,
          },
        );
      }
      await tx.saveRecord(key, "inbound", "done", {
        id: event.id,
        kind: "status",
        timestamp: event.timestamp,
      });
      return;
    }
    const id = buildWhatsAppConversationId(event.contact!, event.account),
      previous = await tx.findRecordById<WhatsAppSupportConversation>(id),
      connection =
        await tx.findRecordById<WhatsAppBusinessAccountConnection>(
          "connection",
        );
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
    const linking = /^LINK [A-F0-9]{12}$/i.test(event.event?.text?.trim() || "")
      ? await verifyAndConsumeWhatsAppAccountLinkCode(
          new MarketingHistoryRecordRepository(
            (tx as WhatsAppConversationRecordRepository).shop,
            (tx as WhatsAppConversationRecordRepository).database,
          ),
          id,
          event.event!.text!,
        )
      : null;
    const selection = resolveAuthoritativeWhatsAppOptionSelection(
      revision?.bundle ?? null,
      previous,
      event.event!,
    );
    const received: WhatsAppConversationMessage = {
      id: `customer:${hashWhatsAppRecordIdentifier(event.id)}`,
      conversationId: id,
      actor: "customer",
      body: linking
        ? linking.linked
          ? "Customer account linked"
          : "Invalid or expired account-link code"
        : selection
          ? selection.label
          : redactSensitiveWhatsAppCustomerText(
              event.event?.text ?? "[unsupported]",
            ),
      metadata: event.event?.metadata,
      kind: event.event?.kind,
      selection,
      status: "received",
      providerId: event.id,
      occurredAt: event.timestamp,
      receivedAt: Date.now(),
    };
    await tx.saveRecord(received.id, "message", id, received);
    let chat: WhatsAppSupportConversation;
    let turnTransitions: string[] = [];
    let outgoingCount = 0;
    if (revision && connection?.active) {
      const result = await advanceWhatsAppConversationWithLookups(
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
      await recordWhatsAppConsentEvidence(
        tx,
        id,
        event.id,
        previous,
        result.conversation,
      );
      chat = {
        ...result.conversation,
        id,
        account: event.account!,
        contact: event.contact!,
        phone: event.phone ?? previous?.phone ?? "",
        userId: event.userId ?? previous?.userId ?? "",
      };
      for (const outgoing of result.outgoing) {
        const message: WhatsAppConversationMessage = {
          id: `message:${randomUUID()}`,
          conversationId: id,
          actor: "bot",
          body: outgoing.body,
          status: "queued",
          occurredAt: Date.now(),
          receivedAt: Date.now(),
          payload: outgoing.payload,
          epoch: outgoing.epoch,
          ...(outgoing.purpose ? { purpose: outgoing.purpose } : {}),
        };
        await queueWhatsAppOutgoingMessage(tx, chat, message, connection);
      }
      await tx.saveRecord(
        `transition:${hashWhatsAppRecordIdentifier(event.id)}`,
        "transition",
        id,
        {
          nodes: result.transitions,
          at: Date.now(),
        },
      );
      turnTransitions = result.transitions;
      outgoingCount = result.outgoing.length;
    } else
      chat = {
        ...(previous ?? {
          node: revision?.bundle.graph.entry ?? "",
          status: "waiting_for_human",
          locale: revision?.bundle.profile.default_language ?? "en",
          attempts: {},
          values: {},
          epoch: 0,
          lastProcessedAt: 0,
          assignedTo: "",
          resolution: "",
        }),
        id,
        account: event.account!,
        contact: event.contact!,
        phone: event.phone ?? "",
        userId: event.userId ?? "",
        revision: revisionId ?? "",
        lastCustomerAt: Math.max(
          previous?.lastCustomerAt ?? 0,
          event.timestamp,
        ),
      };
    if (
      !connection?.active &&
      revision?.bundle.graph.keywords.stop.some(
        (w) =>
          w.trim().toLowerCase() === event.event?.text?.trim().toLowerCase(),
      )
    ) {
      chat.status = "suppressed";
      chat.epoch++;
      chat.resolution = "opted_out";
      turnTransitions = [...turnTransitions, "opted_out"];
    }
    chat.account = event.account!;
    const marketing = new MarketingHistoryRecordRepository(
      (tx as WhatsAppConversationRecordRepository).shop,
      (tx as WhatsAppConversationRecordRepository).database,
    );
    const linked = await marketing.findRecordById<{ customerId: string }>(id);
    if (linked)
      await marketing.saveRecord(
        `native:${linked.customerId}`,
        "native-sync",
        linked.customerId,
        { status: "pending", nonce: randomUUID() },
      );
    telemetry.push(
      ...buildWhatsAppTurnTelemetry({
        shop: (tx as WhatsAppConversationRecordRepository).shop,
        eventId: event.id,
        conversationId: id,
        revision: chat.revision || "",
        packageRevision: revision?.bundle.meta?.package_revision ?? null,
        customer: linked?.customerId || chat.phone || null,
        handlers: revision?.bundle.graph.handlers ?? {},
        previous,
        next: chat,
        transitions: turnTransitions,
        selection,
        inbound: true,
        occurredAt: event.timestamp,
        outgoing: outgoingCount,
      }),
    );
    await tx.saveRecord(id, "conversation", "", chat);
    await tx.saveRecord(
      `query:${hashWhatsAppRecordIdentifier(event.id)}`,
      "query",
      id,
      {
        text: received.body,
        selection,
        status: chat.status === "closed" ? "resolved" : "open",
        node: chat.node,
        assignedTo: chat.assignedTo,
        openedAt: Date.now(),
        resolution: chat.resolution,
      },
    );
    await tx.saveRecord(
      `interaction:${hashWhatsAppRecordIdentifier(event.id)}`,
      "interaction",
      id,
      {
        id: event.id,
        kind: event.event?.kind,
        text: received.body,
        selection,
        metadata: event.event?.metadata,
        sourceNode: previous?.node ?? "",
        destinationNode: chat.node,
        revision: chat.revision,
        occurredAt: event.timestamp,
        receivedAt: received.receivedAt,
        contextId: event.event?.context ?? "",
      },
    );
    await updateSupportQueryResolutionFromConversation(tx, chat);
    await tx.saveRecord(key, "inbound", "done", {
      id: event.id,
      kind: "inbound",
      conversationId: id,
      timestamp: event.timestamp,
    });
  });
  await recordAgentEvents(telemetry);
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
export async function processPendingWhatsAppMessages(
  store: WhatsAppConversationRecordStorage,
  shop: string,
  deliver = sendWhatsAppCloudApiMessage,
  options: WhatsAppProcessingOptions = {},
) {
  return runWithExclusiveWhatsAppWorkerLock(store, async () => {
    const sendDeadline = Date.now() + 10_000;
    const settings = await loadWhatsAppRuntimeSettings(store);
    const lookupOrderStatus = await resolveWhatsAppOrderStatusLookup(
      shop,
      settings,
      options,
    );
    const inbound = await store.listRecords<WhatsAppWebhookEvent>(
      "inbound",
      "pending",
      50,
      0,
      true,
    );
    for (const event of inbound)
      await processIncomingWhatsAppCustomerEvent(
        store,
        event.id,
        event.value,
        settings,
        lookupOrderStatus,
      );
    for (const event of await store.listRecords<WhatsAppWebhookEvent>(
      "inbound",
      "unmatched",
      20,
      0,
      true,
    ))
      await processIncomingWhatsAppCustomerEvent(
        store,
        event.id,
        event.value,
        settings,
        lookupOrderStatus,
      );
    if (options.sweep !== false)
      await sweepIdleWhatsAppConversations(store, settings);
    const pending = await store.listRecords<Outbox>(
      "outbox",
      "pending",
      30,
      0,
      true,
    );
    pending.sort((a, b) => a.value.sequence - b.value.sequence);
    let accepted = 0,
      held = 0;
    for (const record of pending) {
      if (Date.now() >= sendDeadline) break;
      const job = record.value,
        chat = await store.findRecordById<WhatsAppSupportConversation>(
          job.conversationId,
        ),
        connection =
          await store.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          ),
        message = await store.findRecordById<WhatsAppConversationMessage>(
          job.messageId,
        );
      if (job.state !== "queued" || !message) continue;
      const campaign = job.campaignId
        ? await store.findRecordById<{ active: boolean }>(
            `campaign:${job.campaignId}`,
          )
        : null;
      const consent = job.campaignId
        ? await store.findRecordById<{ optedIn: boolean; account: string }>(
            `consent:${job.conversationId}`,
          )
        : null;
      const permitted =
        chat &&
        connection?.active &&
        connection.accountKey === chat.account &&
        connection.generation === job.generation &&
        (job.campaignId
          ? job.payload.type === "template" &&
            !!campaign?.active &&
            !!consent?.optedIn &&
            consent.account === chat.account &&
            chat.status !== "suppressed"
          : canSendWhatsAppCustomerServiceReply(
              // The single opt-out confirmation is the only send allowed after STOP.
              job.purpose === "opt_out_confirmation"
                ? { ...chat, status: "bot_active" }
                : chat,
            ) &&
            (job.actor === "human"
              ? !!chat.assignedTo &&
                ["human_active", "closed"].includes(chat.status)
              : chat.epoch === job.epoch &&
                (job.purpose === "opt_out_confirmation"
                  ? chat.status === "suppressed"
                  : chat.status !== "human_active" &&
                    chat.status !== "suppressed")));
      if (!permitted) {
        if (chat && !job.campaignId && !canSendWhatsAppCustomerServiceReply(chat))
          await recordAgentEvent({
            tenant: shop,
            agent: "whatsapp",
            type: "window_expired",
            id: `whatsapp:cancelled:${job.messageId}`,
            workflow_id: chat.revision || null,
            step_id: chat.node || null,
            customer: chat.phone || null,
            attrs: { conversation: chat.id, reason: "outside_customer_service_window" },
          });
        job.state = "cancelled";
        if (message) {
          message.status = "cancelled";
          await store.saveRecord(
            message.id,
            "message",
            message.conversationId,
            message,
          );
        }
        await store.saveRecord(record.id, "outbox", "done", job);
        continue;
      }
      // Durable before the network boundary. Ambiguous outcomes are held, never blindly retried.
      job.state = "sending";
      message.status = "sending";
      await store.runInDatabaseTransaction(async (tx) => {
        await tx.saveRecord(record.id, "outbox", "sending", job);
        await tx.saveRecord(
          message.id,
          "message",
          message.conversationId,
          message,
        );
      });
      try {
        const providerId = await deliver(
          decryptWhatsAppCloudApiCredentials(connection.credentials, shop),
          job.payload,
        );
        job.state = "accepted";
        message.status = "accepted";
        message.providerId = providerId;
        await store.runInDatabaseTransaction(async (tx) => {
          if (
            (
              await tx.findRecordById<WhatsAppBusinessAccountConnection>(
                "connection",
              )
            )?.generation !== connection.generation
          )
            return;
          await tx.saveRecord(
            `provider:${hashWhatsAppRecordIdentifier(providerId)}`,
            "provider",
            chat.id,
            {
              messageId: message.id,
            },
          );
          await tx.saveRecord(message.id, "message", chat.id, message);
          await tx.saveRecord(record.id, "outbox", "done", job);
        });
        await recordAgentEvent({
          tenant: shop,
          agent: "whatsapp",
          type: "message_out",
          id: `whatsapp:out:${message.id}`,
          workflow_id: chat.revision || null,
          step_id: chat.node || null,
          customer: chat.phone || null,
          attrs: {
            conversation: chat.id,
            actor: job.actor,
            ...(job.purpose ? { purpose: job.purpose } : {}),
            ...(job.campaignId ? { campaign: true } : {}),
            queued_at: job.createdAt,
          },
        });
        accepted++;
      } catch {
        job.state = "held";
        message.status = "held";
        message.error =
          "Delivery was not confirmed. Check Meta records before retrying manually.";
        await store.runInDatabaseTransaction(async (tx) => {
          if (
            (
              await tx.findRecordById<WhatsAppBusinessAccountConnection>(
                "connection",
              )
            )?.generation !== connection.generation
          )
            return;
          await tx.saveRecord(
            message.id,
            "message",
            message.conversationId,
            message,
          );
          await tx.saveRecord(record.id, "outbox", "held", job);
        });
        held++;
      }
    }
    return { accepted, held, received: inbound.length };
  });
}
export async function applyWhatsAppSupportInboxAction(
  store: WhatsAppConversationRecordStorage,
  id: string,
  action: string,
  actor: string,
  text = "",
) {
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Error("Invalid conversation");
  const telemetry: AgentEventInput[] = [];
  const result = await runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const c = await tx.findRecordById<WhatsAppSupportConversation>(id);
      if (!c) throw new Error("Conversation not found");
      const before = c.status;
      if (action === "takeover") {
        c.status = "human_active";
        c.assignedTo = actor;
        c.epoch++;
      } else if (action === "resolve") {
        c.status = c.status === "suppressed" ? "suppressed" : "closed";
        c.resolution = redactSensitiveWhatsAppCustomerText(
          text || "Resolved by support",
        );
        c.epoch++;
      } else if (action === "resume") {
        if (c.status === "suppressed")
          throw new Error("An opted-out contact cannot be resumed here");
        if (!canSendWhatsAppCustomerServiceReply(c))
          throw new Error(
            "Wait for the customer to send a new message before resuming",
          );
        c.status = "bot_active";
        c.assignedTo = "";
        c.values = {};
        c.attempts = {};
        c.epoch++;
        const revision =
          await tx.findRecordById<PublishedWhatsAppWorkflowRevision>(
            `revision:${c.revision}`,
          );
        if (!revision) throw new Error("Pinned workflow missing");
        c.node = revision.bundle.graph.entry;
      } else if (action === "reply") {
        if (
          c.status !== "human_active" ||
          !canSendWhatsAppCustomerServiceReply(c)
        )
          throw new Error(
            "Take over an open customer-service conversation before replying",
          );
        const body = redactSensitiveWhatsAppCustomerText(text).trim();
        if (!body || [...body].length > 4096)
          throw new Error("Enter a reply between 1 and 4096 characters");
        const connection =
          await tx.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
        if (!connection?.active || connection.accountKey !== c.account)
          throw new Error(
            "This conversation does not have an active matching WhatsApp connection",
          );
        const message: WhatsAppConversationMessage = {
          id: `message:${randomUUID()}`,
          conversationId: c.id,
          actor: "human",
          agentId: actor,
          body,
          status: "queued",
          occurredAt: Date.now(),
          receivedAt: Date.now(),
          payload: buildWhatsAppCloudApiMessagePayload(
            { kind: "text", body, labels: {} } as Parameters<
              typeof buildWhatsAppCloudApiMessagePayload
            >[0],
            c.contact,
          ),
          epoch: c.epoch,
        };
        await queueWhatsAppOutgoingMessage(tx, c, message, connection);
      } else throw new Error("Unknown inbox action");
      await tx.saveRecord(c.id, "conversation", "", c);
      await updateSupportQueryResolutionFromConversation(tx, c);
      await recordWhatsAppAuditEvent(tx, `conversation.${action}`, actor, {
        id: c.id,
      });
      const at = Date.now();
      const base = {
        tenant: (tx as WhatsAppConversationRecordRepository).shop,
        agent: "whatsapp" as const,
        workflow_id: c.revision || null,
        step_id: c.node || null,
        customer: c.phone || null,
        occurred_at: at,
      };
      if (action === "takeover" && before !== "human_active")
        telemetry.push({ ...base, type: "handoff", id: `whatsapp:takeover:${c.id}:${at}`, attrs: { conversation: c.id, by: "agent" } });
      if (action === "resolve" && before !== "closed" && c.status === "closed")
        telemetry.push({ ...base, type: "resolved", id: `whatsapp:resolve:${c.id}:${at}`, attrs: { conversation: c.id, contained: false, by: "agent" } });
    }),
  );
  await recordAgentEvents(telemetry);
  return result;
}
export async function eraseWhatsAppConversationAndHistory(
  store: WhatsAppConversationRecordStorage,
  id: string,
  before?: number,
) {
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Error("Invalid conversation");
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      if (before) {
        const c = await tx.findRecordById<WhatsAppSupportConversation>(id);
        if (!c || c.lastCustomerAt >= before) return;
      }
      await tx.saveRecord(`erased:${id}`, "erased", "", { at: Date.now() });
      const marketing = new MarketingHistoryRecordRepository(
        (tx as WhatsAppConversationRecordRepository).shop,
        (tx as WhatsAppConversationRecordRepository).database,
      );
      const linked = await marketing.findRecordById<{ customerId: string }>(id);
      await marketing.deleteRecordById(id);
      if (linked)
        await marketing.saveRecord(
          `native:${linked.customerId}`,
          "native-sync",
          linked.customerId,
          { status: "pending", nonce: randomUUID() },
        );
      for (const kind of ["campaign-review", "campaign"]) {
        for (let offset = 0; ; offset += 1000) {
          const rows = await tx.listRecords<any>(kind, undefined, 1000, offset);
          for (const row of rows)
            if (row.value.recipients?.includes(id)) {
              await tx.saveRecord(row.id, kind, "", {
                ...row.value,
                recipients: row.value.recipients.filter(
                  (v: string) => v !== id,
                ),
                body: "[redacted after contact erasure]",
                template: { ...row.value.template, components: [] },
                ...(kind === "campaign-review" ? { at: 0 } : {}),
              });
            }
          if (rows.length < 1000) break;
        }
      }
      await tx.deleteRecordsByParentId(id);
      await tx.deleteRecordById(id);
      // Retain only event IDs for Meta's retry window; never keep the erased text.
      let offset = 0;
      for (;;) {
        const rows = await tx.listRecords<
          WhatsAppWebhookEvent & { conversationId?: string }
        >("inbound", undefined, 1000, offset);
        for (const row of rows)
          if (
            row.value.conversationId === id ||
            (row.value.contact &&
              buildWhatsAppConversationId(
                row.value.contact,
                row.value.account,
              ) === id)
          )
            await tx.saveRecord(row.id, "inbound", "done", {
              id: row.value.id,
              kind: "deleted",
              timestamp: row.value.timestamp,
            });
        if (rows.length < 1000) break;
        offset += rows.length;
      }
      let offsetOutbox = 0;
      for (;;) {
        const rows = await tx.listRecords<Outbox>(
          "outbox",
          undefined,
          1000,
          offsetOutbox,
        );
        let removed = 0;
        for (const row of rows)
          if (row.value.conversationId === id) {
            await tx.deleteRecordById(row.id);
            removed++;
          }
        if (rows.length < 1000) break;
        offsetOutbox += rows.length - removed;
      }
      await recordWhatsAppAuditEvent(tx, "conversation.erased", "owner", {
        id,
      });
    }),
  );
}
export async function eraseExpiredWhatsAppConversationHistory(
  store: WhatsAppConversationRecordStorage,
) {
  const config =
    (await store.findRecordById<{ retentionDays: number }>("preferences")) ??
    (await store.findRecordById<WhatsAppBusinessAccountConnection>(
      "connection",
    ));
  if (!config) return;
  const cutoff = Date.now() - config.retentionDays * 86_400_000,
    position = (await store.findRecordById<{ offset: number }>(
      "retention-cursor",
    )) ?? {
      offset: 0,
    };
  const rows = await store.listRecords<WhatsAppSupportConversation>(
    "conversation",
    undefined,
    100,
    position.offset,
    true,
  );
  let removed = 0;
  for (const row of rows)
    if (row.value.lastCustomerAt < cutoff) {
      await eraseWhatsAppConversationAndHistory(store, row.id, cutoff);
      removed++;
    }
  await store.saveRecord("retention-cursor", "maintenance", "", {
    offset: rows.length < 100 ? 0 : position.offset + rows.length - removed,
  });
  await runWithExclusiveWhatsAppWorkerLock(store, async () => {
    for (const kind of [
      "inbound",
      "audit",
      "erased",
      "campaign",
      "campaign-review",
    ]) {
      const old = await store.listRecords<Record<string, unknown>>(
        kind,
        kind === "inbound" ? "done" : undefined,
        1000,
        0,
        true,
      );
      const limit = ["audit", "campaign", "campaign-review"].includes(kind)
        ? cutoff
        : Date.now() - 7 * 86_400_000;
      for (const row of old)
        if (row.createdAt < limit) await store.deleteRecordById(row.id);
    }
  });
}
export async function disconnectWhatsAppBusinessAccount(
  store: WhatsAppConversationRecordStorage,
) {
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      await tx.deleteRecordById("connection");
      await recordWhatsAppAuditEvent(tx, "connection.disconnected", "owner");
    }),
  );
}
export async function recoverInterruptedWhatsAppWorker(
  store: WhatsAppConversationRecordStorage,
) {
  // Only call after the owner confirms the previous worker is stopped and checks Meta records.
  const lease = await store.findRecordById("lock");
  const jobs = await store.listRecords<Outbox>("outbox", "sending", 1000);
  for (const row of jobs) {
    const job = row.value;
    job.state = "held";
    await store.saveRecord(row.id, "outbox", "held", job);
    const message = await store.findRecordById<WhatsAppConversationMessage>(
      job.messageId,
    );
    if (message) {
      message.status = "held";
      message.error =
        "Recovered ambiguous send; check Meta before any manual retry.";
      await store.saveRecord(
        message.id,
        "message",
        message.conversationId,
        message,
      );
    }
  }
  if (lease) await store.deleteRecordById("lock", lease);
  await recordWhatsAppAuditEvent(store, "worker.recovered", "owner");
}

export async function queueReviewedWhatsAppTemplateCampaign(
  store: WhatsAppConversationRecordStorage,
  reviewId: string,
  actor: string,
) {
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      if ((await tx.findRecordById<{ enabled: boolean }>("premium:settings"))?.enabled)
        throw Error("Premium owns marketing outreach; queue reviewed campaigns in WhatsApp Premium");

      if (await tx.findRecordById(`campaign:${reviewId}`)) return; // A repeated confirmation never enqueues twice.
      const review = await tx.findRecordById<any>(
          `campaign-review:${reviewId}`,
        ),
        connection =
          await tx.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
      if (
        !review ||
        Date.now() - review.at > 300000 ||
        !connection?.active ||
        connection.generation !== review.generation
      )
        throw Error("Review the campaign again before queuing");
      for (const id of review.recipients) {
        const chat = await tx.findRecordById<WhatsAppSupportConversation>(id),
          consent = await tx.findRecordById<any>(`consent:${id}`);
        if (
          !chat ||
          chat.account !== connection.accountKey ||
          chat.status === "suppressed" ||
          !consent?.optedIn ||
          consent.account !== chat.account
        )
          throw Error("A recipient no longer has marketing consent");
        const payload: WhatsAppCloudApiMessagePayload = {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          ...(chat.contact.includes(".")
            ? { recipient: chat.contact }
            : { to: chat.contact }),
          type: "template",
          template: review.template,
        };
        await queueWhatsAppOutgoingMessage(
          tx,
          chat,
          {
            id: `message:${randomUUID()}`,
            conversationId: id,
            actor: "human",
            agentId: actor,
            body: review.body,
            status: "queued",
            occurredAt: Date.now(),
            receivedAt: Date.now(),
            payload,
            campaignId: reviewId,
            templateName: review.template.name,
            templateLanguage: review.template.language.code,
          },
          connection,
        );
      }
      await tx.saveRecord(`campaign:${reviewId}`, "campaign", "", {
        ...review,
        active: true,
        queuedAt: Date.now(),
      });
      await recordWhatsAppAuditEvent(tx, "campaign.queued", actor, {
        id: reviewId,
        recipients: review.recipients.length,
      });
    }),
  );
}
