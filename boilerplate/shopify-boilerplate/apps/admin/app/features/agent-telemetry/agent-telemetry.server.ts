/**
 * agent_event telemetry (contracts/agency/telemetry/agent-event.schema.json): record, roll up per store-timezone
 * day into AgentMetricDaily, and attribute orders (last touch, 7 days). Recording never throws into the caller,
 * and customer identifiers are always hashed per tenant before they reach the table.
 */
import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  loadAgencyChannelSettings,
  saveAgencyChannelSettings,
} from "../agency-setup/agency-channel-settings.server";

export const AGENT_EVENT_AGENTS = ["email", "whatsapp", "pinterest"] as const;
export type AgentEventAgent = (typeof AGENT_EVENT_AGENTS)[number];
export const AGENT_EVENT_TYPES = [
  "sent", "delivered", "opened", "clicked", "bounced", "complained", "unsubscribed", "expired", "held",
  "conversation_started", "message_in", "message_out", "node_entered", "choice_selected", "handoff",
  "fallback_hit", "opt_out", "opt_in", "window_expired", "resolved",
  "pin_published", "pin_impression", "pin_save", "pin_click",
  "package_imported", "package_published", "agent_run_started", "agent_run_finished",
  "worker_heartbeat", "error", "order_attributed",
] as const;
export type AgentEventType = (typeof AGENT_EVENT_TYPES)[number];

export type AgentEventInput = {
  tenant: string;
  agent: AgentEventAgent;
  type: AgentEventType;
  /** Dedupe key (provider event id); a uuid when omitted. */
  id?: string;
  package_rev?: string | null;
  workflow_id?: string | null;
  step_id?: string | null;
  /** Raw identifier (customer GID, email or phone); hashed here, never stored. */
  customer?: string | null;
  /** Already-hashed reference (see hashAgentCustomerRef). */
  customer_ref?: string | null;
  order_id?: string | null;
  revenue?: number | null;
  currency?: string | null;
  attrs?: Record<string, unknown>;
  occurred_at?: Date | number | string;
};
type TelemetryDatabase = Pick<PrismaClient, "agentEvent" | "agentMetricDaily" | "agencyChannelSettings">;

const clip = (value: unknown, max: number) =>
  value === undefined || value === null || value === "" ? null : String(value).slice(0, max);

/** Email: trimmed lower case. Phone: digits only. Shopify customer GID: unchanged. */
export function normalizeAgentCustomerIdentifier(raw: string): string {
  const value = raw.trim();
  if (/^gid:\/\/shopify\/Customer\/\d+$/.test(value)) return value;
  if (value.includes("@")) return value.toLowerCase();
  const digits = value.replace(/\D/g, "");
  return digits.length >= 6 ? digits : value.toLowerCase();
}

/** sha256(tenant + ':' + normalized identifier), as the contract requires. */
export function hashAgentCustomerRef(tenant: string, raw: string): string {
  return createHash("sha256")
    .update(`${tenant}:${normalizeAgentCustomerIdentifier(raw)}`)
    .digest("hex");
}

function boundedAttrs(attrs: Record<string, unknown> | undefined): string {
  const text = JSON.stringify(attrs && typeof attrs === "object" ? attrs : {});
  return text.length <= 4096 ? text : JSON.stringify({ truncated: true });
}

export function buildAgentEventRow(input: AgentEventInput) {
  if (!input.tenant || !AGENT_EVENT_AGENTS.includes(input.agent))
    throw new Error("Invalid telemetry tenant or agent");
  if (!AGENT_EVENT_TYPES.includes(input.type)) throw new Error("Invalid telemetry type");
  const occurred = input.occurred_at === undefined ? new Date() : new Date(input.occurred_at);
  if (Number.isNaN(occurred.getTime())) throw new Error("Invalid telemetry time");
  const customerRef =
    clip(input.customer_ref, 64) ??
    (input.customer ? hashAgentCustomerRef(input.tenant, input.customer) : null);
  const revenue =
    input.revenue === null || input.revenue === undefined || !Number.isFinite(Number(input.revenue))
      ? null
      : Number(input.revenue);
  return {
    tenant: input.tenant.slice(0, 191),
    id: (input.id || randomUUID()).slice(0, 191),
    agent: input.agent,
    type: input.type,
    package_rev: clip(input.package_rev, 100),
    workflow_id: clip(input.workflow_id, 191),
    step_id: clip(input.step_id, 191),
    customer_ref: customerRef,
    order_id: clip(input.order_id, 191),
    revenue,
    currency: clip(input.currency, 3)?.toUpperCase() ?? null,
    attrs: boundedAttrs(input.attrs),
    occurred_at: occurred,
  };
}

/**
 * Insert one event; a repeated id for the same tenant is ignored (or updated with `upsert`, used for pulled
 * daily aggregates whose value can change). Never throws: telemetry must not break a send or a webhook.
 */
export async function recordAgentEvent(
  input: AgentEventInput,
  options: { database?: Pick<PrismaClient, "agentEvent">; upsert?: boolean } = {},
): Promise<boolean> {
  try {
    const row = buildAgentEventRow(input);
    const database = options.database || db;
    if (options.upsert) {
      const { tenant, id, ...rest } = row;
      await database.agentEvent.upsert({
        where: { tenant_id: { tenant, id } },
        create: row,
        update: rest,
      });
      return true;
    }
    await database.agentEvent.create({ data: row });
    return true;
  } catch {
    return false; // Duplicate id, missing table or invalid input: never surfaced to the caller.
  }
}

export async function recordAgentEvents(
  inputs: AgentEventInput[],
  options: { database?: Pick<PrismaClient, "agentEvent">; upsert?: boolean } = {},
) {
  let recorded = 0;
  for (const input of inputs) if (await recordAgentEvent(input, options)) recorded++;
  return recorded;
}

export function recordWorkerHeartbeat(
  tenant: string,
  agent: AgentEventAgent,
  mode: string,
  startedAt: number,
  result: Record<string, unknown> = {},
  database?: Pick<PrismaClient, "agentEvent">,
) {
  const counts = Object.fromEntries(
    Object.entries(result).filter(([, value]) => typeof value === "number" || typeof value === "boolean"),
  );
  return recordAgentEvent(
    {
      tenant,
      agent,
      type: "worker_heartbeat",
      attrs: { mode, duration_ms: Date.now() - startedAt, ...counts },
    },
    { database },
  );
}

// ---------------------------------------------------------------- store-timezone days

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
function dayFormatter(timezone: string) {
  let formatter = dayFormatters.get(timezone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    }
    dayFormatters.set(timezone, formatter);
  }
  return formatter;
}

/** YYYY-MM-DD of `at` in the store timezone. */
export function zonedDayKey(at: number | Date, timezone: string): string {
  return dayFormatter(timezone).format(new Date(at));
}

function zoneOffsetMs(at: number, timezone: string) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
        .formatToParts(new Date(at))
        .map((p) => [p.type, p.value]),
    );
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    return asUtc - (at - (at % 1000));
  } catch {
    return 0;
  }
}

/** UTC milliseconds of local midnight that starts `day` in the timezone (DST-safe). */
export function zonedDayStart(day: string, timezone: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let start = guess - zoneOffsetMs(guess, timezone);
  start = guess - zoneOffsetMs(start, timezone);
  return start;
}

/** [start, end) UTC milliseconds of a store-timezone day. */
export function zonedDayBounds(day: string, timezone: string): [number, number] {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return [zonedDayStart(day, timezone), zonedDayStart(next, timezone)];
}

/** Last `count` day keys ending today in the store timezone, oldest first. */
export function recentZonedDays(count: number, timezone: string, now = Date.now()): string[] {
  const today = zonedDayKey(now, timezone);
  const [y, m, d] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d - (count - 1 - i))).toISOString().slice(0, 10),
  );
}

/** Reporting timezone: email setting > cached shop ianaTimezone > env default > UTC. */
export async function getAgentReportingTimezone(
  shop: string,
  database: Pick<PrismaClient, "agencyChannelSettings"> = db,
): Promise<string> {
  const [email, telemetry] = await Promise.all([
    loadAgencyChannelSettings(shop, "email", database),
    loadAgencyChannelSettings(shop, "telemetry", database),
  ]);
  const candidates = [
    email.settings.timezone,
    telemetry.settings.shopTimezone,
    process.env.EMAIL_AUTOMATION_TIMEZONE,
    "UTC",
  ];
  for (const value of candidates)
    if (typeof value === "string" && value)
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
        return value;
      } catch {
        /* next */
      }
  return "UTC";
}

// ---------------------------------------------------------------- rollup

type EventRow = {
  agent: string;
  type: string;
  step_id: string | null;
  workflow_id: string | null;
  customer_ref: string | null;
  revenue: number | null;
  attrs: string;
};
const attrsOf = (row: { attrs: string }): Record<string, any> => {
  try {
    return JSON.parse(row.attrs || "{}");
  } catch {
    return {};
  }
};

/** Daily metric values per agent from one day's events (names from x-daily-metrics). */
export function computeDailyAgentMetrics(rows: EventRow[]) {
  const out: Record<string, Record<string, number>> = {
    email: {},
    whatsapp: {},
    pinterest: {},
  };
  const add = (agent: string, metric: string, value = 1) => {
    out[agent] ??= {};
    out[agent][metric] = (out[agent][metric] || 0) + value;
  };
  const unique = new Map<string, Set<string>>();
  for (const row of rows) {
    const attrs = attrsOf(row);
    const a = row.agent;
    if (row.type === "order_attributed") add(a, "revenue", row.revenue || 0);
    if (row.type === "worker_heartbeat") add(a, "heartbeats");
    if (row.type === "error") add(a, "errors");
    if (row.type === "agent_run_finished") add(a, "agent_runs");
    if (a === "email") {
      const map: Record<string, string> = {
        sent: "sent",
        delivered: "delivered",
        bounced: "bounced",
        unsubscribed: "unsubscribed",
        expired: "expired",
        complained: "complained",
        held: "held",
      };
      if (map[row.type]) add(a, map[row.type]);
      if (row.type === "opened" || row.type === "clicked") {
        const key = `${row.type}_unique`;
        const set = unique.get(key) ?? new Set<string>();
        set.add(String(attrs.message_id || `${row.customer_ref}:${row.workflow_id}:${row.step_id}`));
        unique.set(key, set);
      }
    } else if (a === "whatsapp") {
      const map: Record<string, string> = {
        conversation_started: "conversations",
        message_in: "messages_in",
        message_out: "messages_out",
        handoff: "handoffs",
        opt_out: "opt_outs",
        window_expired: "window_expired",
        fallback_hit: "fallbacks",
      };
      if (map[row.type]) add(a, map[row.type]);
      if (row.type === "resolved" && attrs.contained) add(a, "contained");
    } else if (a === "pinterest") {
      if (row.type === "pin_published") add(a, "pins_published");
      const valueOf = () => Number(attrs.value ?? 1) || 0;
      if (row.type === "pin_impression") add(a, "impressions", valueOf());
      if (row.type === "pin_save") add(a, "saves", valueOf());
      if (row.type === "pin_click") add(a, "outbound_clicks", valueOf());
      if (row.type === "error" && attrs.code === "rate_limited") add(a, "rate_limited");
    }
  }
  for (const [key, set] of unique) add("email", key, set.size);
  return out;
}

/** Recompute AgentMetricDaily for the given store-timezone days (idempotent). */
export async function rollupAgentMetricsForDays(
  tenant: string,
  days: string[],
  timezone: string,
  database: TelemetryDatabase = db,
) {
  let written = 0;
  for (const day of days) {
    const [start, end] = zonedDayBounds(day, timezone);
    const rows = await database.agentEvent.findMany({
      where: { tenant, occurred_at: { gte: new Date(start), lt: new Date(end) } },
      select: {
        agent: true,
        type: true,
        step_id: true,
        workflow_id: true,
        customer_ref: true,
        revenue: true,
        attrs: true,
      },
    });
    const metrics = computeDailyAgentMetrics(rows);
    await database.agentMetricDaily.deleteMany({ where: { tenant, day } });
    for (const [agent, values] of Object.entries(metrics))
      for (const [metric, value] of Object.entries(values)) {
        await database.agentMetricDaily.create({ data: { tenant, agent, metric, day, value } });
        written++;
      }
  }
  return written;
}

/**
 * Nightly job: roll up the last `days` store days (default 3, so late receipts and pulled analytics land),
 * then prune heartbeats older than 30 days.
 */
export async function runAgentMetricsRollup(
  tenant: string,
  options: { now?: number; days?: number; database?: TelemetryDatabase } = {},
) {
  const database = options.database || db;
  const timezone = await getAgentReportingTimezone(tenant, database);
  const days = recentZonedDays(Math.max(1, Math.min(options.days ?? 3, 90)), timezone, options.now);
  const metrics = await rollupAgentMetricsForDays(tenant, days, timezone, database);
  const pruned = await database.agentEvent.deleteMany({
    where: {
      tenant,
      type: "worker_heartbeat",
      occurred_at: { lt: new Date((options.now ?? Date.now()) - 30 * 86_400_000) },
    },
  });
  await saveAgencyChannelSettings(
    tenant,
    "telemetry",
    { settings: { lastRollupAt: new Date(options.now ?? Date.now()).toISOString() } },
    database,
  ).catch(() => {});
  return { days: days.length, metrics, prunedHeartbeats: pruned.count, timezone };
}

// ---------------------------------------------------------------- attribution

export const AGENT_ATTRIBUTION_WINDOW_MS = 7 * 86_400_000;
const TOUCH_TYPES = ["clicked", "message_in", "conversation_started", "choice_selected", "pin_click"];

type ShopifyOrderPayload = {
  id?: number | string;
  admin_graphql_api_id?: string;
  created_at?: string;
  total_price?: string | number;
  currency?: string;
  landing_site?: string | null;
  note_attributes?: { name?: string; value?: string }[] | null;
  email?: string | null;
  phone?: string | null;
  customer?: { id?: number | string; email?: string | null; phone?: string | null } | null;
};

/** amid=<message id> from the landing URL (relative or absolute) or a note attribute named amid. */
export function readAgentMessageIdFromOrder(order: ShopifyOrderPayload): string {
  for (const attribute of order.note_attributes || [])
    if (String(attribute?.name || "").toLowerCase() === "amid" && attribute.value)
      return String(attribute.value).slice(0, 191);
  const candidates = [order.landing_site, ...(order.note_attributes || []).map((a) => a?.value)];
  for (const value of candidates) {
    if (!value || !String(value).includes("amid=")) continue;
    try {
      const amid = new URL(String(value), "https://store.invalid").searchParams.get("amid");
      if (amid && /^[A-Za-z0-9_.:-]{1,191}$/.test(amid)) return amid;
    } catch {
      /* ignore */
    }
  }
  return "";
}

/**
 * orders/create → one order_attributed event per order (last touch within 7 days): a tagged email link (amid)
 * wins; otherwise the most recent click/chat by the ordering customer.
 */
export async function attributeShopifyOrderToAgents(
  shop: string,
  order: ShopifyOrderPayload,
  database: Pick<PrismaClient, "agentEvent" | "emailAutomationJob"> = db,
): Promise<{ attributed: boolean; agent?: string; via?: string }> {
  try {
    const orderId = order.admin_graphql_api_id || (order.id ? `gid://shopify/Order/${order.id}` : "");
    if (!orderId) return { attributed: false };
    const at = Date.parse(order.created_at || "") || Date.now();
    const revenue = Number(order.total_price ?? 0);
    const base = {
      tenant: shop,
      type: "order_attributed" as const,
      id: `order_attributed:${orderId}`,
      order_id: orderId,
      revenue: Number.isFinite(revenue) ? revenue : null,
      currency: order.currency || null,
      occurred_at: at,
    };
    const customerGid = order.customer?.id ? `gid://shopify/Customer/${order.customer.id}` : "";
    const amid = readAgentMessageIdFromOrder(order);
    if (amid) {
      const job = await database.emailAutomationJob.findFirst({ where: { shop, id: amid } });
      const sentAt = job?.sendStartedAt?.getTime() ?? job?.updatedAt.getTime() ?? 0;
      if (job && at - sentAt <= AGENT_ATTRIBUTION_WINDOW_MS && at >= sentAt - 60_000) {
        const ok = await recordAgentEvent(
          {
            ...base,
            agent: "email",
            workflow_id: job.workflowId,
            step_id: job.stepId,
            package_rev: job.packageRevision,
            customer: job.customerId,
            attrs: { via: "amid", message_id: amid },
          },
          { database },
        );
        return { attributed: ok, agent: "email", via: "amid" };
      }
    }
    const identifiers = [
      customerGid,
      order.customer?.email || order.email || "",
      order.customer?.phone || order.phone || "",
    ].filter(Boolean);
    if (!identifiers.length) return { attributed: false };
    const refs = identifiers.map((value) => hashAgentCustomerRef(shop, value));
    const touch = await database.agentEvent.findFirst({
      where: {
        tenant: shop,
        customer_ref: { in: refs },
        type: { in: TOUCH_TYPES },
        occurred_at: { gte: new Date(at - AGENT_ATTRIBUTION_WINDOW_MS), lte: new Date(at) },
      },
      orderBy: { occurred_at: "desc" },
    });
    if (!touch) return { attributed: false };
    const ok = await recordAgentEvent(
      {
        ...base,
        agent: touch.agent as AgentEventAgent,
        workflow_id: touch.workflow_id,
        step_id: touch.step_id,
        package_rev: touch.package_rev,
        customer_ref: refs[0],
        attrs: { via: "last_touch", touch_type: touch.type, touch_id: touch.id },
      },
      { database },
    );
    return { attributed: ok, agent: touch.agent, via: "last_touch" };
  } catch {
    return { attributed: false };
  }
}

/** Shopify customers/redact and data requests: all rows for any of the customer's identifiers. */
export function agentCustomerRefsFor(shop: string, identifiers: (string | null | undefined)[]) {
  return [...new Set(identifiers.filter((v): v is string => !!v && !!v.trim()))].map((value) =>
    hashAgentCustomerRef(shop, value),
  );
}
