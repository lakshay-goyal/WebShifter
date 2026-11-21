import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import db from "../db.server";
import { MarketingStore } from "./marketing-store.server";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export type EmailMessage = {
  id: string;
  customerId: string;
  workflowId: string;
  stepId: string;
  templateId: string;
  revision: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  createdAt: number;
  sentAt: number | null;
  providerId: string | null;
  tracking: "enabled" | "disabled" | "unknown";
  status: string;
  deliveredAt: number | null;
  firstOpenedAt: number | null;
  lastOpenedAt: number | null;
  lastClickedAt: number | null;
  opens: number;
  clicks: number;
  bounced: boolean;
  complained: boolean;
};
export type Receipt = {
  id: string;
  providerId: string;
  type: string;
  at: number;
  receivedAt: number;
  link: string;
  messageId: string;
};
export function verifyReceipt(
  raw: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("svix-id") || "",
    stamp = headers.get("svix-timestamp") || "";
  if (
    Buffer.byteLength(raw) > 1_000_000 ||
    !/^[\w-]{1,200}$/.test(id) ||
    !/^\d{10}$/.test(stamp) ||
    Math.abs(now - Number(stamp) * 1000) > 300_000 ||
    !/^whsec_[A-Za-z0-9+/=]+$/.test(secret)
  )
    return false;
  const key = Buffer.from(secret.slice(6), "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key)
    .update(`${id}.${stamp}.${raw}`)
    .digest();
  return (headers.get("svix-signature") || "").split(/\s+/).some((s) => {
    if (!s.startsWith("v1,")) return false;
    const value = Buffer.from(s.slice(3), "base64");
    return value.length === expected.length && timingSafeEqual(value, expected);
  });
}
export function normalizeReceipt(
  input: any,
  id: string,
  now = Date.now(),
): Receipt | null {
  const supported = [
    "sent",
    "delivered",
    "delivery_delayed",
    "opened",
    "clicked",
    "bounced",
    "complained",
    "failed",
    "suppressed",
  ];
  if (
    !input ||
    !supported.includes(String(input.type).replace(/^email\./, "")) ||
    !/^email\./.test(input.type)
  )
    return null;
  const providerId = input.data?.email_id,
    at = Date.parse(input.type === "email.clicked" ? input.data?.click?.timestamp || input.created_at : input.created_at);
  if (
    typeof providerId !== "string" ||
    providerId.length > 200 ||
    !providerId ||
    !Number.isFinite(at) ||
    at > now + 300_000
  )
    throw Error("Invalid email event");
  const link = String(input.data?.click?.link || "").slice(0, 2000);
  const tags = input.data?.tags;
  const messageId = Array.isArray(tags)
    ? tags.find((t: any) => t.name === "agency_message")?.value
    : tags?.agency_message;
  return {
    id,
    providerId,
    type: input.type.slice(6),
    at,
    receivedAt: now,
    link: /^https?:\/\//.test(link) ? link : "",
    messageId:
      typeof messageId === "string" && /^[a-f0-9]{64}$/.test(messageId)
        ? messageId
        : "",
  };
}
export function applyReceipt(message: EmailMessage, event: Receipt) {
  const m = { ...message };
  if (event.type === "sent")
    m.sentAt = Math.min(m.sentAt ?? event.at, event.at);
  if (event.type === "delivered")
    m.deliveredAt = Math.min(m.deliveredAt ?? event.at, event.at);
  if (event.type === "opened") {
    m.opens++;
    m.firstOpenedAt = Math.min(m.firstOpenedAt ?? event.at, event.at);
    m.lastOpenedAt = Math.max(m.lastOpenedAt ?? event.at, event.at);
  }
  if (event.type === "clicked") {
    m.clicks++;
    m.lastClickedAt = Math.max(m.lastClickedAt ?? event.at, event.at);
  }
  if (event.type === "bounced") m.bounced = true;
  if (event.type === "complained") m.complained = true;
  const rank: Record<string, number> = {
    submitting: 0,
    accepted: 1,
    sent: 2,
    delivery_delayed: 2,
    failed: 3,
    suppressed: 3,
    delivered: 4,
    opened: 5,
    clicked: 6,
    bounced: 7,
    complained: 8,
  };
  if ((rank[event.type] ?? 0) > (rank[m.status] ?? 0)) m.status = event.type;
  return m;
}
export function timeMetrics(m: EmailMessage, now = Date.now()) {
  return {
    firstObservedOpenSeconds:
      m.firstOpenedAt !== null && m.sentAt !== null
        ? Math.max(0, (m.firstOpenedAt - m.sentAt) / 1000)
        : null,
    noObservedOpenSeconds:
      m.firstOpenedAt === null && m.sentAt !== null
        ? Math.max(0, (now - m.sentAt) / 1000)
        : null,
    readingDurationSeconds: null,
    readingDurationStatus: "Unavailable in ordinary email clients",
  };
}
export class EmailLedger {
  readonly store: MarketingStore;
  constructor(
    readonly shop: string,
    private database: PrismaClient = db,
  ) {
    this.store = new MarketingStore(shop, database);
  }
  async begin(
    input: Pick<
      EmailMessage,
      | "id"
      | "customerId"
      | "workflowId"
      | "stepId"
      | "templateId"
      | "revision"
      | "to"
      | "subject"
      | "html"
      | "text"
    >,
  ) {
    await this.store.insert(`email:${input.id}`, "email", input.customerId, {
      ...input,
      createdAt: Date.now(),
      sentAt: null,
      providerId: null,
      tracking:
        process.env.EMAIL_TRACKING_ENABLED === "true"
          ? "enabled"
          : process.env.EMAIL_TRACKING_ENABLED === "false"
            ? "disabled"
            : "unknown",
      status: "submitting",
      deliveredAt: null,
      firstOpenedAt: null,
      lastOpenedAt: null,
      lastClickedAt: null,
      opens: 0,
      clicks: 0,
      bounced: false,
      complained: false,
    });
  }
  async accepted(id: string, providerId: string) {
    await this.store.transaction(async (tx) => {
      const m = await tx.get<EmailMessage>(`email:${id}`);
      if (!m) return; // An erased contact must never be resurrected by a late response.
      if (m.providerId && m.providerId !== providerId)
        throw Error("Message provider changed");
      m.providerId = providerId;
      m.sentAt ??= Date.now();
      if (
        ["submitting", "retry_pending", "submission_failed", "held"].includes(
          m.status,
        )
      )
        m.status = "accepted";
      await tx.put(`email:${id}`, "email", m.customerId, m);
      await tx.put(`provider:${digest(providerId)}`, "provider", m.customerId, {
        messageId: id,
      });
    });
    await this.reconcileProvider(providerId);
    const message = await this.store.get<EmailMessage>(`email:${id}`);
    if (message)
      await this.store.put(
        `native:${message.customerId}`,
        "native-sync",
        message.customerId,
        { status: "pending", nonce: crypto.randomUUID() },
      );
  }
  async receive(event: Receipt) {
    await this.store.transaction(async (tx) => {
      // Event identity stays durable after application; no increments on replay.
      if (await tx.get(`receipt:${digest(event.id)}`)) return;
      const tombstone = await tx.get<{ at: number }>(
        "erased-provider:" + digest(event.providerId),
      );
      if (tombstone) return;
      await tx.insert(
        `receipt:${digest(event.id)}`,
        "receipt",
        event.providerId,
        event,
      );
    });
    await this.reconcileProvider(event.providerId);
  }
  async reconcileProvider(providerId: string) {
    for (;;) {
      const receipts = await this.store.list<Receipt>(
        "receipt",
        providerId,
        100,
      );
      if (!receipts.length) return;
      let progress = 0;
      for (const row of receipts) {
        await this.store.transaction(async (tx) => {
          const pending = await tx.get<Receipt>(row.id);
          if (
            !pending ||
            !(await tx.list<Receipt>("receipt", providerId, 100)).some(
              (r) => r.id === row.id,
            )
          )
            return;
          const map = await tx.get<{ messageId: string }>(
            `provider:${digest(providerId)}`,
          );
          const id = map?.messageId || pending.messageId;
          const m = id ? await tx.get<EmailMessage>(`email:${id}`) : null;
          if (!m || (m.providerId && m.providerId !== providerId)) return;
          m.providerId = providerId;
          const next = applyReceipt(m, pending);
          await tx.put(`email:${id}`, "email", m.customerId, next);
          await tx.put(
            `provider:${digest(providerId)}`,
            "provider",
            m.customerId,
            { messageId: id },
          );
          await tx.put(row.id, "event", id, pending);
          if (["bounced", "complained", "suppressed"].includes(pending.type)) {
            await (
              tx as MarketingStore
            ).database.emailAutomationSuppression.upsert({
              where: {
                shop_customerId: { shop: this.shop, customerId: m.customerId },
              },
              create: {
                shop: this.shop,
                customerId: m.customerId,
                reason: pending.type,
              },
              update: { reason: pending.type },
            });
          }
          await tx.put(`native:${m.customerId}`, "native-sync", m.customerId, {
            status: "pending",
            nonce: crypto.randomUUID(),
          });
          progress++;
        });
      }
      if (!progress) return;
    }
  }
  async submissionState(
    id: string,
    status: "retry_pending" | "submission_failed" | "held",
  ) {
    await this.store.transaction(async (tx) => {
      const m = await tx.get<EmailMessage>(`email:${id}`);
      if (m && !m.providerId)
        await tx.put(`email:${id}`, "email", m.customerId, { ...m, status });
    });
  }
  async eraseMessage(m: EmailMessage) {
    await this.store.transaction(async (tx) => {
      if (m.providerId)
        await tx.put(
          "erased-provider:" + digest(m.providerId),
          "tombstone",
          "",
          { at: Date.now() },
        );
      await tx.removeParent(m.id);
      await tx.remove(`email:${m.id}`);
      await tx.put(`native:${m.customerId}`, "native-sync", m.customerId, {
        status: "pending",
        nonce: crypto.randomUUID(),
      });
    });
  }
  async eraseCustomer(customerId: string) {
    for (;;) {
      const rows = await this.store.list<EmailMessage>(
        "email",
        customerId,
        100,
      );
      if (!rows.length) break;
      for (const r of rows)
        await this.store.transaction(async (tx) => {
          if (r.value.providerId)
            await tx.put(
              "erased-provider:" + digest(r.value.providerId),
              "tombstone",
              "",
              { at: Date.now() },
            );
          await tx.removeParent(r.value.id);
          await tx.remove(r.id);
        });
    }
    for (let offset = 0; ; offset += 1000) {
      const rows = await this.store.list<any>(
        "incoming",
        customerId,
        1000,
        offset,
      );
      for (const row of rows)
        await this.store.put(
          `erased-incoming:${digest(row.value.id)}`,
          "tombstone",
          "",
          { at: Date.now() },
        );
      if (rows.length < 1000) break;
    }
    const links = [];
    for (let offset = 0; ; offset += 1000) {
      const rows = await this.store.list<any>("link", customerId, 1000, offset);
      links.push(...rows);
      if (rows.length < 1000) break;
    }
    await this.store.removeParent(customerId);
    for (const row of links)
      await this.store.put(row.id, "link", customerId, row.value);
    await this.store.put(`native:${customerId}`, "native-sync", customerId, {
      status: "pending",
      nonce: crypto.randomUUID(),
    });
  }
}
export type MarketingSession = {
  shop: string;
  isOnline: boolean;
  onlineAccessInfo?: {
    associated_user: { id?: number; account_owner: boolean };
  };
};
export async function requireMarketingAccess(session: MarketingSession) {
  const user = session.onlineAccessInfo?.associated_user;
  if (!session.isOnline || !user)
    throw new Response("Online marketing access required", { status: 403 });
  if (user.account_owner) return;
  if (
    !user.id ||
    !(await new MarketingStore(session.shop).get(`grant:${user.id}`))
  )
    throw new Response("Marketing access has not been granted", {
      status: 403,
    });
}
export function sameOrigin(request: Request) {
  if (
    request.method !== "POST" ||
    request.headers.get("origin") !== new URL(request.url).origin
  )
    throw new Response("Same-origin POST required", { status: 403 });
}
