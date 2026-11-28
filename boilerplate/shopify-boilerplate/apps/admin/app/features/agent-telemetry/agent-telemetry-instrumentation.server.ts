/** Map channel activity onto agent_event rows: email receipts, WhatsApp turns and the Pinterest event pull. */
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  loadAgencyChannelSettings,
  saveAgencyChannelSettings,
} from "../agency-setup/agency-channel-settings.server";
import {
  recordAgentEvent,
  type AgentEventInput,
  type AgentEventType,
} from "./agent-telemetry.server";
import type { EmailEngagementProviderEvent } from "../marketing-history/email-message-and-engagement-types";
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { hashMarketingRecordIdentifier } from "../marketing-history/marketing-record-identifier-hashing.server";

// ---------------------------------------------------------------- email

const EMAIL_RECEIPT_TYPES: Record<string, AgentEventType> = {
  delivered: "delivered",
  opened: "opened",
  clicked: "clicked",
  bounced: "bounced",
  complained: "complained",
  suppressed: "bounced",
  failed: "error",
};

/** Resend receipt → delivered/opened/clicked/bounced/complained, joined to its job (workflow, step, customer). */
export async function recordEmailEngagementTelemetry(
  shop: string,
  event: EmailEngagementProviderEvent,
  database: PrismaClient = db,
) {
  try {
    const type = EMAIL_RECEIPT_TYPES[event.type];
    if (!type) return false;
    let messageId = event.messageId;
    if (!messageId) {
      const map = await new MarketingHistoryRecordRepository(shop, database).findRecordById<{
        messageId: string;
      }>(`provider:${hashMarketingRecordIdentifier(event.providerId)}`);
      messageId = map?.messageId || "";
    }
    const job = messageId
      ? await database.emailAutomationJob.findFirst({ where: { shop, id: messageId } })
      : null;
    let host = "";
    try {
      host = event.link ? new URL(event.link).host : "";
    } catch {
      host = "";
    }
    return recordAgentEvent(
      {
        tenant: shop,
        agent: "email",
        type,
        id: `email:receipt:${event.id}`,
        workflow_id: job?.workflowId ?? null,
        step_id: job?.stepId ?? null,
        package_rev: job?.packageRevision ?? null,
        customer: job?.customerId ?? null,
        attrs: {
          message_id: messageId || null,
          provider_type: event.type,
          ...(host ? { link_host: host } : {}),
        },
        occurred_at: event.at,
      },
      { database },
    );
  } catch {
    return false;
  }
}

/** customers/update with email marketing now unsubscribed → unsubscribed, credited to the last email sent. */
export async function recordEmailUnsubscribeTelemetry(
  shop: string,
  webhookId: string,
  payload: any,
  database: PrismaClient = db,
) {
  try {
    const state = String(
      payload?.email_marketing_consent?.state || payload?.emailMarketingConsent?.marketingState || "",
    ).toLowerCase();
    if (state !== "unsubscribed") return false;
    const customerId = payload?.admin_graphql_api_id || (payload?.id ? `gid://shopify/Customer/${payload.id}` : "");
    if (!customerId) return false;
    const last = await database.emailAutomationJob.findFirst({
      where: {
        shop,
        customerId,
        providerId: { not: null },
        updatedAt: { gte: new Date(Date.now() - 30 * 86_400_000) },
      },
      orderBy: { updatedAt: "desc" },
    });
    return recordAgentEvent(
      {
        tenant: shop,
        agent: "email",
        type: "unsubscribed",
        id: `email:unsubscribed:${webhookId || customerId}`,
        workflow_id: last?.workflowId ?? null,
        step_id: last?.stepId ?? null,
        package_rev: last?.packageRevision ?? null,
        customer: customerId,
        attrs: { message_id: last?.id ?? null, source: "shopify_consent" },
      },
      { database },
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- WhatsApp

const MARKERS = new Set(["opted_out", "opted_in", "timeout", "expired"]);

type WhatsAppTurnContext = {
  shop: string;
  eventId: string;
  conversationId: string;
  revision: string;
  packageRevision?: string | null;
  /** Linked Shopify customer GID, else the phone number (hashed before storage). */
  customer: string | null;
  handlers: Record<string, string>;
  previous: { status?: string; node?: string; consent?: { status?: string } | null } | null;
  next: { status?: string; node?: string; resolution?: string; consent?: { status?: string } | null };
  transitions: string[];
  selection?: { accepted?: boolean; optionId?: string | null } | null;
  inbound: boolean;
  occurredAt: number;
  outgoing: number;
};

/** Pure: the events one engine turn produces (recorded by the caller after its transaction commits). */
export function buildWhatsAppTurnTelemetry(c: WhatsAppTurnContext): AgentEventInput[] {
  const base = {
    tenant: c.shop,
    agent: "whatsapp" as const,
    workflow_id: c.revision || null,
    package_rev: c.packageRevision || c.revision || null,
    customer: c.customer,
    occurred_at: c.occurredAt,
  };
  const attrs = { conversation: c.conversationId };
  const events: AgentEventInput[] = [];
  const key = `whatsapp:${c.eventId}`;
  if (c.inbound)
    events.push({ ...base, type: "message_in", id: `${key}:in`, step_id: c.previous?.node || null, attrs });
  if (c.inbound && (!c.previous || c.previous.status === "closed"))
    events.push({ ...base, type: "conversation_started", id: `${key}:start`, step_id: c.next.node || null, attrs });
  if (c.selection?.accepted && c.selection.optionId)
    events.push({
      ...base,
      type: "choice_selected",
      id: `${key}:choice`,
      step_id: c.previous?.node || null,
      attrs: { ...attrs, option: c.selection.optionId },
    });
  const fallbacks = new Set([c.handlers.unknown, c.handlers.unsupported].filter(Boolean));
  c.transitions.forEach((node, index) => {
    if (MARKERS.has(node)) return;
    events.push({ ...base, type: "node_entered", id: `${key}:node:${index}`, step_id: node, attrs });
    if (fallbacks.has(node))
      events.push({ ...base, type: "fallback_hit", id: `${key}:fallback:${index}`, step_id: node, attrs });
  });
  if (c.transitions.includes("expired"))
    events.push({ ...base, type: "window_expired", id: `${key}:expired`, step_id: c.previous?.node || null, attrs });
  if (c.next.status === "waiting_for_human" && c.previous?.status !== "waiting_for_human")
    events.push({
      ...base,
      type: "handoff",
      id: `${key}:handoff`,
      step_id: c.next.node || null,
      attrs: { ...attrs, after_hours: c.next.node === c.handlers.after_hours },
    });
  const before = c.previous?.consent?.status;
  const after = c.next.consent?.status;
  if (after && after !== before) {
    if (/opt(ed)?_?out|suppress/i.test(after) || c.transitions.includes("opted_out"))
      events.push({ ...base, type: "opt_out", id: `${key}:opt_out`, attrs });
    else if (/opt(ed)?_?in|subscribed/i.test(after) || c.transitions.includes("opted_in"))
      events.push({ ...base, type: "opt_in", id: `${key}:opt_in`, attrs });
  } else if (!after) {
    if (c.transitions.includes("opted_out")) events.push({ ...base, type: "opt_out", id: `${key}:opt_out`, attrs });
    if (c.transitions.includes("opted_in")) events.push({ ...base, type: "opt_in", id: `${key}:opt_in`, attrs });
  }
  if (c.next.status === "closed" && c.previous?.status !== "closed")
    events.push({
      ...base,
      type: "resolved",
      id: `${key}:resolved`,
      step_id: c.next.node || null,
      attrs: {
        ...attrs,
        resolution: c.next.resolution || "",
        contained: c.previous?.status !== "human_active" && c.previous?.status !== "waiting_for_human",
      },
    });
  return events;
}

// ---------------------------------------------------------------- Pinterest

type PinterestPulledEvent = {
  seq: number;
  event_key: string;
  event_type: string;
  occurred_at?: string;
  pin_id?: string | null;
  provider_pin_id?: string | null;
  product_id?: string | null;
  value?: number | null;
  payload?: Record<string, unknown> | null;
};

const PINTEREST_TYPES: Record<string, { type: AgentEventType; code?: string }> = {
  pin_published: { type: "pin_published" },
  pin_impression: { type: "pin_impression" },
  pin_save: { type: "pin_save" },
  pin_click: { type: "pin_click" },
  pin_rate_limited: { type: "error", code: "rate_limited" },
  pin_rejected: { type: "error", code: "pin_rejected" },
  pin_uncertain: { type: "error", code: "pin_uncertain" },
};

/** Pure mapping of one pulled Pinterest agent event; null for event types the contract does not carry. */
export function mapPinterestAgentEvent(shop: string, event: PinterestPulledEvent): AgentEventInput | null {
  const mapped = PINTEREST_TYPES[event.event_type];
  if (!mapped || !event.event_key) return null;
  return {
    tenant: shop,
    agent: "pinterest",
    type: mapped.type,
    id: `pinterest:${event.event_key}`,
    step_id: event.pin_id || null,
    occurred_at: event.occurred_at || Date.now(),
    attrs: {
      seq: event.seq,
      source_type: event.event_type,
      ...(mapped.code ? { code: mapped.code } : {}),
      ...(event.value !== undefined && event.value !== null ? { value: Number(event.value) } : {}),
      ...(event.product_id ? { product_id: event.product_id } : {}),
      ...(event.provider_pin_id ? { provider_pin_id: event.provider_pin_id } : {}),
    },
  };
}

/**
 * Pull GET /v1/tenants/{t}/events?after=<cursor> with the viewer token and upsert agent_event rows (daily
 * aggregates re-emit with a new seq, so upsert keeps them idempotent). The cursor is stored per shop.
 */
export async function pullPinterestAgentEvents(
  shop: string,
  client: { events(after: number, limit: number): Promise<{ events?: PinterestPulledEvent[]; next_after?: number }> },
  options: { database?: PrismaClient; maxPages?: number } = {},
) {
  const database = options.database || db;
  const telemetry = await loadAgencyChannelSettings(shop, "telemetry", database);
  let cursor = Number(telemetry.settings.pinterestCursor || 0) || 0;
  let pulled = 0;
  let recorded = 0;
  for (let page = 0; page < (options.maxPages ?? 10); page++) {
    const response = await client.events(cursor, 500);
    const events = Array.isArray(response?.events) ? response.events : [];
    for (const event of events) {
      pulled++;
      const row = mapPinterestAgentEvent(shop, event);
      if (row && (await recordAgentEvent(row, { database, upsert: true }))) recorded++;
    }
    const next = Number(response?.next_after ?? cursor);
    if (!Number.isFinite(next) || next <= cursor || !events.length) {
      if (Number.isFinite(next) && next > cursor) cursor = next;
      break;
    }
    cursor = next;
  }
  await saveAgencyChannelSettings(
    shop,
    "telemetry",
    { settings: { pinterestCursor: cursor, pinterestPulledAt: new Date().toISOString() } },
    database,
  );
  return { pulled, recorded, cursor };
}
