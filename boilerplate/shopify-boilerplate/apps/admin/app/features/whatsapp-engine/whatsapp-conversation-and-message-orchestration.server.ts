/** Coordinate verified inbound events, the human inbox, durable outbound messages, campaigns, connection and erasure.
 * Tier-neutral: conversation automation (the one-time chatbot) plugs in through `WhatsAppConversationAutomation`. */
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { verifyAndConsumeWhatsAppAccountLinkCode } from "../marketing-history/whatsapp-customer-account-linking.server";
import { WhatsAppConversationRecordRepository } from "./whatsapp-conversation-record-repository.server";
import { createHash, randomUUID } from "node:crypto";
import {
  DEFAULT_WHATSAPP_STOP_KEYWORDS,
  matchesWhatsAppKeyword,
  normalizeWhatsAppRuntimeSettings,
  type WhatsAppRuntimeSettings,
  type WhatsAppChatbotOptionSelection,
  canSendWhatsAppCustomerServiceReply,
  resolveWhatsAppMessageDeliveryStatus,
  parseMetaWhatsAppWebhookEvents,
  buildWhatsAppCloudApiMessagePayload,
  redactSensitiveWhatsAppCustomerText,
  type WhatsAppConversationState,
  type WhatsAppWebhookEvent,
  type WhatsAppCloudApiMessagePayload,
} from "./whatsapp-cloud-messaging.mjs";
import {
  runWithExclusiveWhatsAppWorkerLock,
  type WhatsAppConversationRecordStorage,
} from "./whatsapp-conversation-record-repository.server";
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
import { listOptionalPluginHooks } from "../../lib/optional-plugin-hooks.server";
import type {
  WhatsAppConversationAutomation,
  WhatsAppConversationAutomationRun,
} from "./whatsapp-conversation-automation";
export type {
  WhatsAppAutomatedConversation,
  WhatsAppAutomationAdvanceResult,
  WhatsAppAutomationCustomerTurn,
  WhatsAppAutomationCustomerTurnInput,
  WhatsAppConversationAutomation,
  WhatsAppConversationAutomationRun,
} from "./whatsapp-conversation-automation";
export const hashWhatsAppRecordIdentifier = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const buildWhatsAppConversationId = (contact: string, account = "") =>
  `conversation:${hashWhatsAppRecordIdentifier(account ? `${account}:${contact}` : contact)}`;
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
export type WhatsAppProcessingOptions = {
  /** Run the automation's idle/expiry sweep (default true; the inline webhook pass skips it). */
  sweep?: boolean;
  /** Conversation automation; undefined uses the optional plugin hook, null forces inbox-only handling. */
  automation?: WhatsAppConversationAutomation | null;
};
/** The explicit automation when given, otherwise the one contributed by an installed plugin (or none). */
export async function resolveWhatsAppConversationAutomation(
  explicit?: WhatsAppConversationAutomation | null,
): Promise<WhatsAppConversationAutomation | null> {
  if (explicit !== undefined) return explicit;
  return (await listOptionalPluginHooks("whatsAppConversationAutomation"))[0] ?? null;
}
export async function recordWhatsAppConsentEvidence(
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
export async function updateSupportQueryResolutionFromConversation(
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
/** Enable or pause outbound sending (and any automation). Persisted audit names stay bot.activated/bot.paused. */
export async function setWhatsAppSendingEnabled(
  store: WhatsAppConversationRecordStorage,
  active: boolean,
  options: { automation?: WhatsAppConversationAutomation | null } = {},
) {
  const automation = await resolveWhatsAppConversationAutomation(options.automation);
  const requirement = automation?.activationRequirement;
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
          (requirement && !(await requirement.isMet(tx))))
      )
        throw new Error(
          requirement?.message ??
            "Verify credentials, subscribe the app and verify the webhook first",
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
export async function queueWhatsAppOutgoingMessage(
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
  run: WhatsAppConversationAutomationRun | null,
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
    const turn = run
      ? await run.prepareCustomerTurn(tx, {
          conversationId: id,
          event,
          previous,
          connection,
        })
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
    const selection: WhatsAppChatbotOptionSelection | null =
      turn?.selection ?? null;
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
    const result = turn ? await turn.advance({ linking }) : null;
    if (result && connection) {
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
          node: turn?.newConversation.node ?? "",
          status: "waiting_for_human",
          locale: turn?.newConversation.locale ?? "en",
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
        revision: turn?.revisionId ?? "",
        lastCustomerAt: Math.max(
          previous?.lastCustomerAt ?? 0,
          event.timestamp,
        ),
      };
    if (!result) {
      // No automation ran this turn: the engine still honours STOP/START. A paused workflow supplies its
      // own STOP keywords; otherwise the defaults and the runtime-settings START keywords apply.
      const keywords = turn?.keywords ?? {
        stop: DEFAULT_WHATSAPP_STOP_KEYWORDS,
        start: settings.start_keywords,
      };
      const text = event.event?.kind === "text" ? event.event.text : "";
      const engineKeywords = !turn?.keywords;
      if (
        keywords.stop.some(
          (w) => w.trim().toLowerCase() === event.event?.text?.trim().toLowerCase(),
        )
      ) {
        chat.status = "suppressed";
        chat.epoch++;
        chat.resolution = "opted_out";
        turnTransitions = [...turnTransitions, "opted_out"];
        if (engineKeywords)
          chat.consent = {
            status: "opted_out",
            at: event.timestamp,
            source: "keyword",
            keyword: String(text ?? "").trim().toLowerCase(),
          };
      } else if (
        chat.status === "suppressed" &&
        matchesWhatsAppKeyword(keywords.start, text)
      ) {
        chat.status = "waiting_for_human";
        chat.epoch++;
        chat.resolution = "";
        turnTransitions = [...turnTransitions, "opted_in"];
        chat.consent = {
          status: "opted_in",
          at: event.timestamp,
          source: "keyword",
          keyword: String(text ?? "").trim().toLowerCase(),
        };
      }
      await recordWhatsAppConsentEvidence(tx, id, event.id, previous, chat);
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
        packageRevision: turn?.packageRevision ?? null,
        customer: linked?.customerId || chat.phone || null,
        handlers: turn?.handlers ?? {},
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
export async function processPendingWhatsAppMessages(
  store: WhatsAppConversationRecordStorage,
  shop: string,
  deliver = sendWhatsAppCloudApiMessage,
  options: WhatsAppProcessingOptions = {},
) {
  return runWithExclusiveWhatsAppWorkerLock(store, async () => {
    const sendDeadline = Date.now() + 10_000;
    const settings = await loadWhatsAppRuntimeSettings(store);
    const automation = await resolveWhatsAppConversationAutomation(
      options.automation,
    );
    const run = automation
      ? await automation.startRun({ store, shop, settings })
      : null;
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
        run,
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
        run,
      );
    if (options.sweep !== false && run)
      await run.sweepIdleConversations(store);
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
  options: { automation?: WhatsAppConversationAutomation | null } = {},
) {
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Error("Invalid conversation");
  const telemetry: AgentEventInput[] = [];
  const automation =
    action === "resume"
      ? await resolveWhatsAppConversationAutomation(options.automation)
      : null;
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
        const node = automation ? await automation.resumeNode(tx, c) : null;
        if (node === null) throw new Error("Pinned workflow missing");
        c.node = node;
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
