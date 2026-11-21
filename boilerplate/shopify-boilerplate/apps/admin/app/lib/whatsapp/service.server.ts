import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  advance,
  canReply,
  nextDeliveryStatus,
  normalizeWebhook,
  parseBundle,
  payloadFor,
  redact,
  type Bundle,
  type Conversation,
  type NormalizedEvent,
  type Payload,
} from "./core.mjs";
import { locked, type Store } from "./store.server";
import {
  decrypt,
  encrypt,
  send,
  type Connection,
  type Credentials,
} from "./provider.server";

export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const conversationId = (contact: string, account = "") =>
  `conversation:${digest(account ? `${account}:${contact}` : contact)}`;
export type Draft = { etag: string; bundle: Bundle };
export type Revision = { id: string; bundle: Bundle; publishedAt: number };
export type Chat = Conversation & {
  id: string;
  account: string;
  contact: string;
  phone: string;
  userId: string;
};
export type ChatMessage = {
  id: string;
  conversationId: string;
  actor: "customer" | "bot" | "human";
  agentId?: string;
  body: string;
  status: string;
  providerId?: string;
  occurredAt: number;
  receivedAt: number;
  payload?: Payload;
  epoch?: number;
  error?: string;
};
type Outbox = {
  messageId: string;
  conversationId: string;
  actor: "bot" | "human";
  epoch: number;
  generation: string;
  state: "queued" | "sending" | "accepted" | "held" | "cancelled";
  payload: Payload;
  createdAt: number;
  sequence: number;
};
export async function audit(
  store: Store,
  action: string,
  actor: string,
  details: Record<string, unknown> = {},
) {
  await store.put(`audit:${randomUUID()}`, "audit", "", {
    action,
    actor,
    details,
    at: Date.now(),
  });
}
async function updateQueries(store: Store, chat: Chat) {
  let offset = 0;
  for (;;) {
    const rows = await store.list<{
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
        await store.put(row.id, "query", chat.id, row.value);
      }
    if (rows.length < 1000) break;
    offset += rows.length;
  }
}
export async function saveDraft(store: Store, input: unknown, etag: string) {
  const bundle = parseBundle(input);
  return locked(store, () =>
    store.transaction(async (tx) => {
      const current = await tx.get<Draft>("draft");
      if ((current?.etag ?? "") !== etag)
        throw new Error(
          "The draft changed in another tab. Reload before saving.",
        );
      const draft = { etag: randomUUID(), bundle };
      await tx.put("draft", "draft", "", draft);
      await audit(tx, "draft.saved", "owner");
      return draft;
    }),
  );
}
export async function publish(store: Store, etag: string) {
  return locked(store, () =>
    store.transaction(async (tx) => {
      const draft = await tx.get<Draft>("draft");
      if (!draft || draft.etag !== etag)
        throw new Error("Save and reload the current draft before publishing");
      const revision = {
        id: randomUUID(),
        bundle: parseBundle(draft.bundle),
        publishedAt: Date.now(),
      };
      await tx.put(`revision:${revision.id}`, "revision", "", revision);
      await tx.put("published", "published", "", { id: revision.id });
      await audit(tx, "workflow.published", "owner", { revision: revision.id });
      return revision;
    }),
  );
}
export async function saveConnection(
  store: Store,
  shop: string,
  credentials: Credentials,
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
  return locked(store, () =>
    store.transaction(async (tx) => {
      const connection: Connection = {
        credentials: encrypt(credentials, shop),
        accountKey: `${credentials.wabaId}:${credentials.phoneId}`,
        active: false,
        verifiedAt: 0,
        webhookVerifiedAt: 0,
        subscribedAt: 0,
        retentionDays,
        phoneLabel: "",
        generation: randomUUID(),
      };
      await tx.put("connection", "connection", "", connection);
      await tx.put("preferences", "preferences", "", { retentionDays });
      await audit(tx, "connection.saved", "owner");
      return connection;
    }),
  );
}
export async function setActive(store: Store, active: boolean) {
  return locked(store, () =>
    store.transaction(async (tx) => {
      const c = await tx.get<Connection>("connection");
      if (!c) throw new Error("Save a WhatsApp connection first");
      if (
        active &&
        (!c.verifiedAt ||
          !c.webhookVerifiedAt ||
          !c.subscribedAt ||
          !(await tx.get("published")))
      )
        throw new Error(
          "Verify credentials, subscribe the app, verify the webhook and publish a workflow first",
        );
      c.active = active;
      await tx.put("connection", "connection", "", c);
      await audit(tx, active ? "bot.activated" : "bot.paused", "owner");
    }),
  );
}
export async function ingest(store: Store, body: unknown, c: Credentials) {
  const events = normalizeWebhook(body, c.wabaId, c.phoneId);
  return store.transaction(async (tx) => {
    const connection = await tx.get<Connection>("connection");
    if (!connection || connection.accountKey !== `${c.wabaId}:${c.phoneId}`)
      throw new Error("Connection changed before webhook persistence");
    let count = 0;
    for (const event of events) {
      const erased = event.contact
        ? await tx.get<{ at: number }>(
            `erased:${conversationId(event.contact, event.account)}`,
          )
        : null;
      const stale =
        event.timestamp < Date.now() - 7 * 86_400_000 ||
        (erased && event.timestamp <= erased.at);
      if (
        await tx.insert(
          `inbound:${digest(event.id)}`,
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
async function queueMessage(
  store: Store,
  chat: Chat,
  message: ChatMessage,
  connection: Connection,
) {
  const counter = (await store.get<{ value: number }>("sequence")) ?? {
    value: 0,
  };
  counter.value++;
  await store.put("sequence", "sequence", "", counter);
  await store.put(message.id, "message", chat.id, message);
  const job: Outbox = {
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
  await store.put(`outbox:${message.id}`, "outbox", "pending", job);
}
async function processInbound(
  store: Store,
  key: string,
  event: NormalizedEvent,
) {
  await store.transaction(async (tx) => {
    if (event.kind === "status") {
      const map = await tx.get<{ messageId: string }>(
        `provider:${digest(event.providerId!)}`,
      );
      if (!map) {
        await tx.put(key, "inbound", "unmatched", event);
        return;
      } // Unknown provider activity must never block customer messages.
      const message = await tx.get<ChatMessage>(map.messageId);
      if (message) {
        message.status = nextDeliveryStatus(message.status, event.status!);
        if (event.errorCode) message.error = `Meta error ${event.errorCode}`;
        await tx.put(message.id, "message", message.conversationId, message);
        await tx.put(
          `status:${digest(event.id)}`,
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
      await tx.put(key, "inbound", "done", {
        id: event.id,
        kind: "status",
        timestamp: event.timestamp,
      });
      return;
    }
    const id = conversationId(event.contact!, event.account),
      previous = await tx.get<Chat>(id),
      connection = await tx.get<Connection>("connection");
    const published = await tx.get<{ id: string }>("published"),
      revisionId =
        previous && previous.status !== "closed"
          ? previous.revision
          : published?.id;
    const revision = revisionId
      ? await tx.get<Revision>(`revision:${revisionId}`)
      : null;
    const received: ChatMessage = {
      id: `customer:${digest(event.id)}`,
      conversationId: id,
      actor: "customer",
      body: redact(event.event?.text ?? event.event?.choice ?? "[unsupported]"),
      status: "received",
      providerId: event.id,
      occurredAt: event.timestamp,
      receivedAt: Date.now(),
    };
    await tx.put(received.id, "message", id, received);
    let chat: Chat;
    if (revision && connection?.active) {
      const result = advance(
        parseBundle(revision.bundle),
        previous,
        event.event!,
        { revision: revision.id, token: randomBytes(8).toString("hex") },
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
        const message: ChatMessage = {
          id: `message:${randomUUID()}`,
          conversationId: id,
          actor: "bot",
          body: outgoing.body,
          status: "queued",
          occurredAt: Date.now(),
          receivedAt: Date.now(),
          payload: outgoing.payload,
          epoch: outgoing.epoch,
        };
        await queueMessage(tx, chat, message, connection);
      }
      await tx.put(`transition:${digest(event.id)}`, "transition", id, {
        nodes: result.transitions,
        at: Date.now(),
      });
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
    }
    chat.account = event.account!;
    await tx.put(id, "conversation", "", chat);
    await tx.put(`query:${digest(event.id)}`, "query", id, {
      text: received.body,
      status: chat.status === "closed" ? "resolved" : "open",
      node: chat.node,
      assignedTo: chat.assignedTo,
      openedAt: Date.now(),
      resolution: chat.resolution,
    });
    await updateQueries(tx, chat);
    await tx.put(key, "inbound", "done", {
      id: event.id,
      kind: "inbound",
      conversationId: id,
      timestamp: event.timestamp,
    });
  });
}
export async function work(store: Store, shop: string, deliver = send) {
  return locked(store, async () => {
    const sendDeadline = Date.now() + 10_000;
    const inbound = await store.list<NormalizedEvent>(
      "inbound",
      "pending",
      50,
      0,
      true,
    );
    for (const event of inbound)
      await processInbound(store, event.id, event.value);
    for (const event of await store.list<NormalizedEvent>(
      "inbound",
      "unmatched",
      20,
      0,
      true,
    ))
      await processInbound(store, event.id, event.value);
    const pending = await store.list<Outbox>("outbox", "pending", 30, 0, true);
    pending.sort((a, b) => a.value.sequence - b.value.sequence);
    let accepted = 0,
      held = 0;
    for (const record of pending) {
      if (Date.now() >= sendDeadline) break;
      const job = record.value,
        chat = await store.get<Chat>(job.conversationId),
        connection = await store.get<Connection>("connection"),
        message = await store.get<ChatMessage>(job.messageId);
      if (job.state !== "queued" || !message) continue;
      const permitted =
        chat &&
        connection?.active &&
        connection.accountKey === chat.account &&
        connection.generation === job.generation &&
        canReply(chat) &&
        (job.actor === "human"
          ? !!chat.assignedTo &&
            ["human_active", "closed"].includes(chat.status)
          : chat.epoch === job.epoch &&
            chat.status !== "human_active" &&
            chat.status !== "suppressed");
      if (!permitted) {
        job.state = "cancelled";
        if (message) {
          message.status = "cancelled";
          await store.put(
            message.id,
            "message",
            message.conversationId,
            message,
          );
        }
        await store.put(record.id, "outbox", "done", job);
        continue;
      }
      // Durable before the network boundary. Ambiguous outcomes are held, never blindly retried.
      job.state = "sending";
      message.status = "sending";
      await store.transaction(async (tx) => {
        await tx.put(record.id, "outbox", "sending", job);
        await tx.put(message.id, "message", message.conversationId, message);
      });
      try {
        const providerId = await deliver(
          decrypt(connection.credentials, shop),
          job.payload,
        );
        job.state = "accepted";
        message.status = "accepted";
        message.providerId = providerId;
        await store.transaction(async (tx) => {
          if (
            (await tx.get<Connection>("connection"))?.generation !==
            connection.generation
          )
            return;
          await tx.put(`provider:${digest(providerId)}`, "provider", chat.id, {
            messageId: message.id,
          });
          await tx.put(message.id, "message", chat.id, message);
          await tx.put(record.id, "outbox", "done", job);
        });
        accepted++;
      } catch {
        job.state = "held";
        message.status = "held";
        message.error =
          "Delivery was not confirmed. Check Meta records before retrying manually.";
        await store.transaction(async (tx) => {
          if (
            (await tx.get<Connection>("connection"))?.generation !==
            connection.generation
          )
            return;
          await tx.put(message.id, "message", message.conversationId, message);
          await tx.put(record.id, "outbox", "held", job);
        });
        held++;
      }
    }
    return { accepted, held, received: inbound.length };
  });
}
export async function chatAction(
  store: Store,
  id: string,
  action: string,
  actor: string,
  text = "",
) {
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Error("Invalid conversation");
  return locked(store, () =>
    store.transaction(async (tx) => {
      const c = await tx.get<Chat>(id);
      if (!c) throw new Error("Conversation not found");
      if (action === "takeover") {
        c.status = "human_active";
        c.assignedTo = actor;
        c.epoch++;
      } else if (action === "resolve") {
        c.status = c.status === "suppressed" ? "suppressed" : "closed";
        c.resolution = redact(text || "Resolved by support");
        c.epoch++;
      } else if (action === "resume") {
        if (c.status === "suppressed")
          throw new Error("An opted-out contact cannot be resumed here");
        if (!canReply(c))
          throw new Error(
            "Wait for the customer to send a new message before resuming",
          );
        c.status = "bot_active";
        c.assignedTo = "";
        c.values = {};
        c.attempts = {};
        c.epoch++;
        const revision = await tx.get<Revision>(`revision:${c.revision}`);
        if (!revision) throw new Error("Pinned workflow missing");
        c.node = revision.bundle.graph.entry;
      } else if (action === "reply") {
        if (c.status !== "human_active" || !canReply(c))
          throw new Error(
            "Take over an open customer-service conversation before replying",
          );
        const body = redact(text).trim();
        if (!body || [...body].length > 4096)
          throw new Error("Enter a reply between 1 and 4096 characters");
        const connection = await tx.get<Connection>("connection");
        if (!connection?.active || connection.accountKey !== c.account)
          throw new Error(
            "This conversation does not have an active matching WhatsApp connection",
          );
        const message: ChatMessage = {
          id: `message:${randomUUID()}`,
          conversationId: c.id,
          actor: "human",
          agentId: actor,
          body,
          status: "queued",
          occurredAt: Date.now(),
          receivedAt: Date.now(),
          payload: payloadFor(
            { kind: "text", body, labels: {} } as Parameters<
              typeof payloadFor
            >[0],
            c.contact,
          ),
          epoch: c.epoch,
        };
        await queueMessage(tx, c, message, connection);
      } else throw new Error("Unknown inbox action");
      await tx.put(c.id, "conversation", "", c);
      await updateQueries(tx, c);
      await audit(tx, `conversation.${action}`, actor, { id: c.id });
    }),
  );
}
export async function eraseConversation(
  store: Store,
  id: string,
  before?: number,
) {
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Error("Invalid conversation");
  return locked(store, () =>
    store.transaction(async (tx) => {
      if (before) {
        const c = await tx.get<Chat>(id);
        if (!c || c.lastCustomerAt >= before) return;
      }
      await tx.put(`erased:${id}`, "erased", "", { at: Date.now() });
      await tx.removeParent(id);
      await tx.remove(id);
      // Retain only event IDs for Meta's retry window; never keep the erased text.
      let offset = 0;
      for (;;) {
        const rows = await tx.list<
          NormalizedEvent & { conversationId?: string }
        >("inbound", undefined, 1000, offset);
        for (const row of rows)
          if (
            row.value.conversationId === id ||
            (row.value.contact &&
              conversationId(row.value.contact, row.value.account) === id)
          )
            await tx.put(row.id, "inbound", "done", {
              id: row.value.id,
              kind: "deleted",
              timestamp: row.value.timestamp,
            });
        if (rows.length < 1000) break;
        offset += rows.length;
      }
      let offsetOutbox = 0;
      for (;;) {
        const rows = await tx.list<Outbox>(
          "outbox",
          undefined,
          1000,
          offsetOutbox,
        );
        let removed = 0;
        for (const row of rows)
          if (row.value.conversationId === id) {
            await tx.remove(row.id);
            removed++;
          }
        if (rows.length < 1000) break;
        offsetOutbox += rows.length - removed;
      }
      await audit(tx, "conversation.erased", "owner", { id });
    }),
  );
}
export async function prune(store: Store) {
  const config =
    (await store.get<{ retentionDays: number }>("preferences")) ??
    (await store.get<Connection>("connection"));
  if (!config) return;
  const cutoff = Date.now() - config.retentionDays * 86_400_000,
    position = (await store.get<{ offset: number }>("retention-cursor")) ?? {
      offset: 0,
    };
  const rows = await store.list<Chat>(
    "conversation",
    undefined,
    100,
    position.offset,
    true,
  );
  let removed = 0;
  for (const row of rows)
    if (row.value.lastCustomerAt < cutoff) {
      await eraseConversation(store, row.id, cutoff);
      removed++;
    }
  await store.put("retention-cursor", "maintenance", "", {
    offset: rows.length < 100 ? 0 : position.offset + rows.length - removed,
  });
  await locked(store, async () => {
    for (const kind of ["inbound", "audit", "erased"]) {
      const old = await store.list<Record<string, unknown>>(
        kind,
        kind === "inbound" ? "done" : undefined,
        1000,
        0,
        true,
      );
      const limit = kind === "audit" ? cutoff : Date.now() - 7 * 86_400_000;
      for (const row of old)
        if (row.createdAt < limit) await store.remove(row.id);
    }
  });
}
export async function disconnect(store: Store) {
  return locked(store, () =>
    store.transaction(async (tx) => {
      await tx.remove("connection");
      await audit(tx, "connection.disconnected", "owner");
    }),
  );
}
export async function recover(store: Store) {
  // Only call after the owner confirms the previous worker is stopped and checks Meta records.
  const lease = await store.get("lock");
  const jobs = await store.list<Outbox>("outbox", "sending", 1000);
  for (const row of jobs) {
    const job = row.value;
    job.state = "held";
    await store.put(row.id, "outbox", "held", job);
    const message = await store.get<ChatMessage>(job.messageId);
    if (message) {
      message.status = "held";
      message.error =
        "Recovered ambiguous send; check Meta before any manual retry.";
      await store.put(message.id, "message", message.conversationId, message);
    }
  }
  if (lease) await store.remove("lock", lease);
  await audit(store, "worker.recovered", "owner");
}
