/**
 * Read models for /app/agents. Every loader is scoped to one shop (tenant), takes a 7|30|90-day range in the
 * store timezone and an injectable database, and reads AgentMetricDaily for series (today is computed live from
 * AgentEvent when the rollup has not run yet). Customer identifiers are only ever compared as tenant hashes.
 */
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  agentCustomerRefsFor,
  computeDailyAgentMetrics,
  recentZonedDays,
  zonedDayBounds,
  zonedDayKey,
} from "../agent-telemetry/agent-telemetry.server";
import { loadAgencyChannelSettings } from "../agency-setup/agency-channel-settings.server";

export type AgentsDashboardDatabase = PrismaClient;
export const AGENTS_DASHBOARD_RANGES = [7, 30, 90] as const;
export type AgentsDashboardRange = (typeof AGENTS_DASHBOARD_RANGES)[number];
export const AGENTS = ["email", "whatsapp", "pinterest"] as const;
type Agent = (typeof AGENTS)[number];
const DAY_MS = 86_400_000;
const MAX_SCAN = 50_000;

export function normalizeAgentsDashboardRange(value: unknown): AgentsDashboardRange {
  const n = Number(value);
  return (AGENTS_DASHBOARD_RANGES as readonly number[]).includes(n) ? (n as AgentsDashboardRange) : 30;
}

export type QueryOptions = {
  range: AgentsDashboardRange;
  timezone: string;
  database?: AgentsDashboardDatabase;
  now?: number;
};

export const parseAttrs = (text: string | null | undefined): Record<string, any> => {
  try {
    const value = JSON.parse(text || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};
const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Start of the range (local midnight of the oldest day) and end (now). */
export function rangeBounds(range: number, timezone: string, now = Date.now()) {
  const days = recentZonedDays(range, timezone, now);
  return { days, start: new Date(zonedDayBounds(days[0], timezone)[0]), end: new Date(now) };
}

// ---------------------------------------------------------------- series

export type MetricSeries = {
  days: string[];
  /** agent -> metric -> value per day (aligned with days). */
  values: Record<string, Record<string, number[]>>;
  liveToday: boolean;
};

export async function loadAgentMetricSeries(
  shop: string,
  range: number,
  timezone: string,
  database: AgentsDashboardDatabase = db,
  now = Date.now(),
): Promise<MetricSeries> {
  const days = recentZonedDays(range, timezone, now);
  const index = new Map(days.map((day, i) => [day, i]));
  const values: MetricSeries["values"] = { email: {}, whatsapp: {}, pinterest: {} };
  const put = (agent: string, metric: string, day: string, value: number) => {
    const i = index.get(day);
    if (i === undefined) return;
    values[agent] ??= {};
    values[agent][metric] ??= days.map(() => 0);
    values[agent][metric][i] = value;
  };
  const rows = await database.agentMetricDaily.findMany({
    where: { tenant: shop, day: { in: days } },
    select: { agent: true, metric: true, day: true, value: true },
  });
  for (const row of rows) put(row.agent, row.metric, row.day, row.value);
  const today = days[days.length - 1];
  let liveToday = false;
  if (!rows.some((row) => row.day === today)) {
    const [start, end] = zonedDayBounds(today, timezone);
    const events = await database.agentEvent.findMany({
      where: { tenant: shop, occurred_at: { gte: new Date(start), lt: new Date(end) } },
      select: { agent: true, type: true, step_id: true, workflow_id: true, customer_ref: true, revenue: true, attrs: true },
      take: MAX_SCAN,
    });
    for (const [agent, metrics] of Object.entries(computeDailyAgentMetrics(events)))
      for (const [metric, value] of Object.entries(metrics)) put(agent, metric, today, value);
    liveToday = true;
  }
  return { days, values, liveToday };
}

export function seriesOf(series: MetricSeries, agent: string, metric: string): number[] {
  return series.values[agent]?.[metric] ?? series.days.map(() => 0);
}
/** Total of the last `lastDays` entries of a metric. */
export function totalOf(series: MetricSeries, agent: string, metric: string, lastDays = series.days.length) {
  return sum(seriesOf(series, agent, metric).slice(-lastDays));
}

// ---------------------------------------------------------------- overview

export type AgentStatus = "active" | "paused" | "not set up";
export type AgentOverviewRow = {
  agent: Agent;
  label: string;
  status: AgentStatus;
  lastActivityAt: string | null;
  packageRevision: string | null;
  interactionsLabel: string;
  interactions7: number;
  interactions30: number;
  revenue: number;
  openErrors: number;
};

async function emailPackageState(shop: string, database: AgentsDashboardDatabase) {
  const pkg = await database.emailAutomationPackage.findUnique({ where: { shop } }).catch(() => null);
  if (!pkg) return { status: "not set up" as AgentStatus, revision: null };
  const meta = parseAttrs(pkg.payload).meta;
  return {
    status: (pkg.active ? "active" : "paused") as AgentStatus,
    revision: String(meta?.package_revision || pkg.revision),
  };
}

type RecordReader = { findRecordById<T>(id: string): Promise<T | null> };
async function whatsappPackageState(shop: string, records?: RecordReader) {
  try {
    const store =
      records ??
      new (
        await import("../whatsapp-engine/whatsapp-conversation-record-repository.server")
      ).WhatsAppConversationRecordRepository(shop);
    const published = await store.findRecordById<{ id?: string }>("published");
    const connection = await store.findRecordById<{ active?: boolean }>("connection");
    if (!published?.id) return { status: "not set up" as AgentStatus, revision: null };
    const revision = await store.findRecordById<{ bundle?: { meta?: { package_revision?: string } } }>(
      `revision:${published.id}`,
    );
    return {
      status: (connection?.active ? "active" : "paused") as AgentStatus,
      revision: String(revision?.bundle?.meta?.package_revision || published.id),
    };
  } catch {
    return { status: "not set up" as AgentStatus, revision: null };
  }
}

async function pinterestCachedDashboard(shop: string) {
  try {
    const { PinterestWorkspaceRepository } = await import("../pinterest-engine/pinterest-workspace-repository.server");
    const { pinterestProfileForClient } = await import("../pinterest-engine/pinterest-client-profile");
    const repo = new PinterestWorkspaceRepository(shop);
    const profile = pinterestProfileForClient();
    const [settings, cached] = await Promise.all([repo.settings(profile), repo.cached(profile)]);
    return { enabled: !!settings?.enabled, cached: cached ?? null };
  } catch {
    return { enabled: false, cached: null };
  }
}

async function pinterestPackageState(shop: string, database: AgentsDashboardDatabase) {
  const [channel, workspace] = await Promise.all([
    loadAgencyChannelSettings(shop, "pinterest", database),
    pinterestCachedDashboard(shop),
  ]);
  const configured =
    Object.keys(channel.secrets).length > 0 || Object.keys(channel.settings).length > 0 || !!workspace.cached;
  const latest = await database.agentEvent
    .findFirst({
      where: { tenant: shop, agent: "pinterest", package_rev: { not: null } },
      orderBy: { occurred_at: "desc" },
      select: { package_rev: true },
    })
    .catch(() => null);
  return {
    status: (workspace.enabled ? "active" : configured ? "paused" : "not set up") as AgentStatus,
    revision: latest?.package_rev ?? null,
  };
}

const INTERACTIONS: Record<Agent, { label: string; metrics: string[] }> = {
  email: { label: "emails sent", metrics: ["sent"] },
  whatsapp: { label: "conversations", metrics: ["conversations"] },
  pinterest: { label: "saves + outbound clicks", metrics: ["saves", "outbound_clicks"] },
};
const LABELS: Record<Agent, string> = { email: "Email", whatsapp: "WhatsApp", pinterest: "Pinterest" };

export async function loadAgentsOverview(
  shop: string,
  options: QueryOptions & { whatsappRecords?: RecordReader },
) {
  const database = options.database ?? db;
  const now = options.now ?? Date.now();
  const series = await loadAgentMetricSeries(shop, Math.max(options.range, 30), options.timezone, database, now);
  const sevenDaysAgo = new Date(now - 7 * DAY_MS);
  const [email, whatsapp, pinterest, errors, stuckJobs, currencyRow] = await Promise.all([
    emailPackageState(shop, database),
    whatsappPackageState(shop, options.whatsappRecords),
    pinterestPackageState(shop, database),
    database.agentEvent.groupBy({
      by: ["agent"],
      where: { tenant: shop, type: "error", occurred_at: { gte: sevenDaysAgo } },
      _count: { _all: true },
    }),
    database.emailAutomationJob.count({ where: { shop, status: { in: ["held", "expired"] } } }),
    database.agentEvent.findFirst({
      where: { tenant: shop, type: "order_attributed", currency: { not: null } },
      orderBy: { occurred_at: "desc" },
      select: { currency: true },
    }),
  ]);
  const states: Record<Agent, { status: AgentStatus; revision: string | null }> = { email, whatsapp, pinterest };
  const rows: AgentOverviewRow[] = [];
  for (const agent of AGENTS) {
    const last = await database.agentEvent.findFirst({
      where: { tenant: shop, agent, type: { not: "worker_heartbeat" } },
      orderBy: { occurred_at: "desc" },
      select: { occurred_at: true },
    });
    const count = (days: number) => sum(INTERACTIONS[agent].metrics.map((m) => totalOf(series, agent, m, days)));
    rows.push({
      agent,
      label: LABELS[agent],
      status: states[agent].status,
      lastActivityAt: last?.occurred_at.toISOString() ?? null,
      packageRevision: states[agent].revision,
      interactionsLabel: INTERACTIONS[agent].label,
      interactions7: count(7),
      interactions30: count(30),
      revenue: round2(totalOf(series, agent, "revenue", options.range)),
      openErrors:
        (errors.find((e) => e.agent === agent)?._count._all ?? 0) + (agent === "email" ? stuckJobs : 0),
    });
  }
  return {
    rows,
    currency: currencyRow?.currency ?? null,
    totalRevenue: round2(sum(rows.map((r) => r.revenue))),
  };
}

// ---------------------------------------------------------------- email

export type EmailStepRow = {
  workflowId: string;
  stepId: string;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
  bounced: number;
  deliveryRate: number | null;
  openRate: number | null;
  clickRate: number | null;
  unsubscribeRate: number | null;
  bounceRate: number | null;
  revenue: number;
  orders: number;
};

function emailRow(workflowId: string, stepId: string): EmailStepRow {
  return {
    workflowId, stepId, sent: 0, delivered: 0, opened: 0, clicked: 0, unsubscribed: 0, bounced: 0,
    deliveryRate: null, openRate: null, clickRate: null, unsubscribeRate: null, bounceRate: null, revenue: 0, orders: 0,
  };
}
function finishEmailRow(row: EmailStepRow) {
  row.deliveryRate = ratio(row.delivered, row.sent);
  row.openRate = ratio(row.opened, row.sent);
  row.clickRate = ratio(row.clicked, row.sent);
  row.unsubscribeRate = ratio(row.unsubscribed, row.sent);
  row.bounceRate = ratio(row.bounced, row.sent);
  row.revenue = round2(row.revenue);
  return row;
}

/** Rates are over emails sent. Opens and clicks count unique messages (attrs.message_id). */
export async function loadEmailAgentReport(shop: string, options: QueryOptions) {
  const database = options.database ?? db;
  const now = options.now ?? Date.now();
  const { start } = rangeBounds(options.range, options.timezone, now);
  const [events, series, queue, stuck] = await Promise.all([
    database.agentEvent.findMany({
      where: {
        tenant: shop,
        agent: "email",
        occurred_at: { gte: start, lte: new Date(now) },
        type: { in: ["sent", "delivered", "opened", "clicked", "unsubscribed", "bounced", "order_attributed"] },
      },
      select: { type: true, workflow_id: true, step_id: true, customer_ref: true, revenue: true, attrs: true },
      take: MAX_SCAN,
    }),
    loadAgentMetricSeries(shop, options.range, options.timezone, database, now),
    database.emailAutomationJob.groupBy({ by: ["status"], where: { shop }, _count: { _all: true } }),
    database.emailAutomationJob.findMany({
      where: { shop, status: { in: ["held", "expired"] } },
      orderBy: { dueAt: "asc" },
      take: 200,
      select: { id: true, workflowId: true, stepId: true, status: true, dueAt: true, error: true, attempts: true },
    }),
  ]);
  const steps = new Map<string, EmailStepRow>();
  const unique = new Map<string, Set<string>>();
  for (const event of events) {
    const workflowId = event.workflow_id || "(none)";
    const stepId = event.step_id || "(none)";
    const key = `${workflowId}\u0000${stepId}`;
    const row = steps.get(key) ?? emailRow(workflowId, stepId);
    steps.set(key, row);
    if (event.type === "order_attributed") {
      row.revenue += event.revenue || 0;
      row.orders++;
    } else if (event.type === "opened" || event.type === "clicked") {
      const id = String(parseAttrs(event.attrs).message_id || `${event.customer_ref}`);
      const setKey = `${key}\u0000${event.type}`;
      const set = unique.get(setKey) ?? new Set<string>();
      set.add(id);
      unique.set(setKey, set);
    } else {
      (row as Record<string, any>)[event.type] += 1;
    }
  }
  for (const [setKey, set] of unique) {
    const [workflowId, stepId, type] = setKey.split("\u0000");
    const row = steps.get(`${workflowId}\u0000${stepId}`)!;
    if (type === "opened") row.opened = set.size;
    else row.clicked = set.size;
  }
  const stepRows = [...steps.values()].map(finishEmailRow).sort((a, b) =>
    a.workflowId === b.workflowId ? a.stepId.localeCompare(b.stepId) : a.workflowId.localeCompare(b.workflowId),
  );
  const workflows = new Map<string, EmailStepRow>();
  for (const step of stepRows) {
    const row = workflows.get(step.workflowId) ?? emailRow(step.workflowId, "");
    workflows.set(step.workflowId, row);
    for (const field of ["sent", "delivered", "opened", "clicked", "unsubscribed", "bounced", "revenue", "orders"] as const)
      row[field] += step[field];
  }
  const queueDepth: Record<string, number> = { pending: 0, processing: 0, held: 0, expired: 0, paused: 0 };
  for (const group of queue) queueDepth[group.status] = group._count._all;
  return {
    workflows: [...workflows.values()].map(finishEmailRow),
    steps: stepRows,
    queueDepth,
    stuckJobs: stuck.map((job) => ({ ...job, dueAt: job.dueAt.toISOString() })),
    series: {
      days: series.days,
      sent: seriesOf(series, "email", "sent"),
      opened: seriesOf(series, "email", "opened_unique"),
      clicked: seriesOf(series, "email", "clicked_unique"),
      revenue: seriesOf(series, "email", "revenue"),
    },
  };
}

// ---------------------------------------------------------------- whatsapp

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export async function loadWhatsAppAgentReport(shop: string, options: QueryOptions) {
  const database = options.database ?? db;
  const now = options.now ?? Date.now();
  const { start } = rangeBounds(options.range, options.timezone, now);
  const [events, series] = await Promise.all([
    database.agentEvent.findMany({
      where: {
        tenant: shop,
        agent: "whatsapp",
        occurred_at: { gte: start, lte: new Date(now) },
        type: { in: ["conversation_started", "message_out", "node_entered", "resolved", "handoff"] },
      },
      orderBy: { occurred_at: "asc" },
      select: { type: true, step_id: true, attrs: true, occurred_at: true },
      take: MAX_SCAN,
    }),
    loadAgentMetricSeries(shop, options.range, options.timezone, database, now),
  ]);
  const startedAt = new Map<string, number>();
  const firstResponse = new Map<string, number>();
  const lastNode = new Map<string, string>();
  const nodeCounts = new Map<string, number>();
  let resolved = 0;
  let contained = 0;
  for (const event of events) {
    const attrs = parseAttrs(event.attrs);
    const conversation = attrs.conversation ? String(attrs.conversation) : "";
    const at = event.occurred_at.getTime();
    if (event.type === "conversation_started" && conversation && !startedAt.has(conversation))
      startedAt.set(conversation, at);
    if (event.type === "message_out" && conversation && startedAt.has(conversation) && !firstResponse.has(conversation))
      firstResponse.set(conversation, Math.max(0, at - startedAt.get(conversation)!));
    if (event.type === "node_entered") {
      const node = event.step_id || "(unknown)";
      nodeCounts.set(node, (nodeCounts.get(node) || 0) + 1);
      if (conversation) lastNode.set(conversation, node);
    }
    if (event.type === "resolved") {
      resolved++;
      if (attrs.contained) contained++;
    }
  }
  const conversations = totalOf(series, "whatsapp", "conversations");
  const handoffs = totalOf(series, "whatsapp", "handoffs");
  const endedAt = new Map<string, number>();
  for (const node of lastNode.values()) endedAt.set(node, (endedAt.get(node) || 0) + 1);
  const tracked = lastNode.size;
  const nodes = [...nodeCounts.entries()]
    .map(([node, entered]) => ({
      node,
      entered,
      lastNodeConversations: endedAt.get(node) || 0,
      dropOffRate: ratio(endedAt.get(node) || 0, tracked),
    }))
    .sort((a, b) => b.entered - a.entered || a.node.localeCompare(b.node));
  return {
    conversations,
    messagesIn: totalOf(series, "whatsapp", "messages_in"),
    messagesOut: totalOf(series, "whatsapp", "messages_out"),
    resolved,
    contained,
    containmentRate: ratio(contained, resolved),
    handoffs,
    handoffRate: ratio(handoffs, conversations),
    medianFirstResponseMs: median([...firstResponse.values()]),
    optOuts: totalOf(series, "whatsapp", "opt_outs"),
    windowExpired: totalOf(series, "whatsapp", "window_expired"),
    fallbacks: totalOf(series, "whatsapp", "fallbacks"),
    nodes,
    series: {
      days: series.days,
      conversations: seriesOf(series, "whatsapp", "conversations"),
      messagesIn: seriesOf(series, "whatsapp", "messages_in"),
      messagesOut: seriesOf(series, "whatsapp", "messages_out"),
    },
  };
}

// ---------------------------------------------------------------- pinterest

const numberOrNull = (value: unknown) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : null);

export async function loadPinterestAgentReport(shop: string, options: QueryOptions) {
  const database = options.database ?? db;
  const now = options.now ?? Date.now();
  const [series, channel, workspace] = await Promise.all([
    loadAgentMetricSeries(shop, options.range, options.timezone, database, now),
    loadAgencyChannelSettings(shop, "pinterest", database),
    pinterestCachedDashboard(shop),
  ]);
  const value = workspace.cached?.value && typeof workspace.cached.value === "object" ? workspace.cached.value : {};
  const summary = value.summary && typeof value.summary === "object" ? value.summary : {};
  const count = (...candidates: unknown[]) => {
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) return candidate.length;
      const n = numberOrNull(candidate);
      if (n !== null) return n;
    }
    return null;
  };
  const health = (channel.settings.tokenHealth ?? value.token_health ?? null) as Record<string, unknown> | null;
  return {
    published: count(summary.published, summary.published_count, value.published_count, value.published),
    pending: count(summary.pending, summary.pending_count, value.pending_count, value.pending),
    cachedAt: typeof workspace.cached?.savedAt === "string" ? workspace.cached.savedAt : null,
    tokenHealth: health
      ? {
          status: String(health.status ?? "unknown"),
          expiresAt: health.expiresAt ?? health.expires_at ? String(health.expiresAt ?? health.expires_at) : null,
          checkedAt: health.checkedAt ? String(health.checkedAt) : null,
        }
      : null,
    pinsPublished: totalOf(series, "pinterest", "pins_published"),
    impressions: totalOf(series, "pinterest", "impressions"),
    saves: totalOf(series, "pinterest", "saves"),
    outboundClicks: totalOf(series, "pinterest", "outbound_clicks"),
    rateLimited: totalOf(series, "pinterest", "rate_limited"),
    series: {
      days: series.days,
      impressions: seriesOf(series, "pinterest", "impressions"),
      saves: seriesOf(series, "pinterest", "saves"),
      clicks: seriesOf(series, "pinterest", "outbound_clicks"),
    },
  };
}

// ---------------------------------------------------------------- customer timeline

export type TimelineIdentifiers = { email?: string | null; phone?: string | null; customerId?: string | null };
export type AdminGraphql = { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> };
const CUSTOMER_LOOKUP = `#graphql
query AgentsDashboardCustomerLookup($query: String!) { customers(first: 5, query: $query) { nodes { id } } }`;
export const TIMELINE_LIMIT = 500;

export function normalizeTimelineIdentifiers(input: TimelineIdentifiers) {
  const email = String(input.email ?? "").trim().toLowerCase().slice(0, 254);
  const phoneRaw = String(input.phone ?? "").trim().slice(0, 40);
  const phone = phoneRaw.replace(/[^\d+]/g, "");
  const gidRaw = String(input.customerId ?? "").trim();
  const customerId = /^gid:\/\/shopify\/Customer\/\d+$/.test(gidRaw)
    ? gidRaw
    : /^\d+$/.test(gidRaw)
      ? `gid://shopify/Customer/${gidRaw}`
      : "";
  return {
    email: /^[^\s@]+@[^\s@]+$/.test(email) ? email : "",
    phone: phone.replace(/\D/g, "").length >= 6 ? phone : "",
    customerId,
  };
}

/** Shopify customers matching the exact email/phone; failures (no scope, offline) are ignored. */
export async function lookupShopifyCustomerIds(admin: AdminGraphql | null | undefined, email: string, phone: string) {
  if (!admin?.graphql) return [];
  const ids: string[] = [];
  const queries = [email ? `email:"${email.replace(/["\\]/g, "")}"` : "", phone ? `phone:"${phone.replace(/["\\]/g, "")}"` : ""];
  for (const query of queries.filter(Boolean))
    try {
      const response = await admin.graphql(CUSTOMER_LOOKUP, { variables: { query } });
      const body = (await response.json()) as { data?: { customers?: { nodes?: { id?: string }[] } } };
      for (const node of body.data?.customers?.nodes ?? [])
        if (node?.id && /^gid:\/\/shopify\/Customer\/\d+$/.test(node.id)) ids.push(node.id);
    } catch {
      /* lookup is best effort */
    }
  return ids;
}

export type TimelineEvent = {
  id: string;
  agent: string;
  type: string;
  occurredAt: string;
  workflowId: string | null;
  stepId: string | null;
  orderId: string | null;
  revenue: number | null;
  currency: string | null;
  detail: string;
};

function describeEvent(type: string, attrs: Record<string, any>) {
  const parts: string[] = [];
  if (attrs.via) parts.push(`via ${attrs.via}`);
  if (attrs.code) parts.push(String(attrs.code));
  if (attrs.kind) parts.push(String(attrs.kind));
  if (type === "resolved") parts.push(attrs.contained ? "contained" : "not contained");
  if (attrs.deferred) parts.push("deferred");
  return parts.join(", ").slice(0, 200);
}

export async function loadCustomerTimeline(
  shop: string,
  identifiers: TimelineIdentifiers,
  options: { database?: AgentsDashboardDatabase; admin?: AdminGraphql | null } = {},
) {
  const database = options.database ?? db;
  const normalized = normalizeTimelineIdentifiers(identifiers);
  if (!normalized.email && !normalized.phone && !normalized.customerId)
    return { searched: false, events: [] as TimelineEvent[], orders: [] as TimelineEvent[], truncated: false, matchedCustomers: 0 };
  const gids = await lookupShopifyCustomerIds(options.admin, normalized.email, normalized.phone);
  const refs = agentCustomerRefsFor(shop, [normalized.email, normalized.phone, normalized.customerId, ...gids]);
  const rows = await database.agentEvent.findMany({
    where: { tenant: shop, customer_ref: { in: refs } },
    orderBy: { occurred_at: "desc" },
    take: TIMELINE_LIMIT + 1,
    select: {
      id: true, agent: true, type: true, occurred_at: true, workflow_id: true, step_id: true,
      order_id: true, revenue: true, currency: true, attrs: true,
    },
  });
  const events: TimelineEvent[] = rows.slice(0, TIMELINE_LIMIT).map((row) => ({
    id: row.id,
    agent: row.agent,
    type: row.type,
    occurredAt: row.occurred_at.toISOString(),
    workflowId: row.workflow_id,
    stepId: row.step_id,
    orderId: row.order_id,
    revenue: row.revenue,
    currency: row.currency,
    detail: describeEvent(row.type, parseAttrs(row.attrs)),
  }));
  return {
    searched: true,
    events,
    orders: events.filter((event) => event.type === "order_attributed" && event.orderId),
    truncated: rows.length > TIMELINE_LIMIT,
    matchedCustomers: new Set(gids).size,
  };
}

// ---------------------------------------------------------------- health

export async function loadAgentsHealth(shop: string, options: { database?: AgentsDashboardDatabase } = {}) {
  const database = options.database ?? db;
  const [beats, errors, telemetry] = await Promise.all([
    database.agentEvent.findMany({
      where: { tenant: shop, type: "worker_heartbeat" },
      orderBy: { occurred_at: "desc" },
      take: 500,
      select: { agent: true, attrs: true, occurred_at: true },
    }),
    database.agentEvent.findMany({
      where: { tenant: shop, type: "error" },
      orderBy: { occurred_at: "desc" },
      take: 20,
      select: { id: true, agent: true, workflow_id: true, step_id: true, attrs: true, occurred_at: true },
    }),
    loadAgencyChannelSettings(shop, "telemetry", database),
  ]);
  const heartbeats = new Map<string, { agent: string; mode: string; at: string }>();
  for (const beat of beats) {
    const mode = String(parseAttrs(beat.attrs).mode || "default");
    const key = `${beat.agent}:${mode}`;
    if (!heartbeats.has(key)) heartbeats.set(key, { agent: beat.agent, mode, at: beat.occurred_at.toISOString() });
  }
  const str = (value: unknown) => (typeof value === "string" && value ? value : null);
  return {
    heartbeats: [...heartbeats.values()].sort((a, b) => a.agent.localeCompare(b.agent) || a.mode.localeCompare(b.mode)),
    errors: errors.map((row) => {
      const attrs = parseAttrs(row.attrs);
      return {
        id: row.id,
        agent: row.agent,
        at: row.occurred_at.toISOString(),
        code: attrs.code ? String(attrs.code).slice(0, 80) : null,
        message: attrs.message ? String(attrs.message).slice(0, 300) : null,
        workflowId: row.workflow_id,
        stepId: row.step_id,
      };
    }),
    lastRollupAt: str(telemetry.settings.lastRollupAt),
    pinterestCursor: numberOrNull(telemetry.settings.pinterestCursor),
    pinterestPulledAt: str(telemetry.settings.pinterestPulledAt),
  };
}

// ---------------------------------------------------------------- formatting + CSV

/** A store-timezone date and time (e.g. "Nov 28, 2026, 9:15 AM"). */
export function formatInStoreTimezone(iso: string | null | undefined, timezone: string) {
  if (!iso) return "never";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(
      new Date(iso),
    );
  } catch {
    return new Date(iso).toISOString();
  }
}
export { zonedDayKey };

/** One CSV cell: text with formula prefixes (= + - @, also tab/CR) are neutralised with ', then RFC 4180 quoting. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}
export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
const pct = (value: number | null) => (value === null ? "" : (value * 100).toFixed(1));

export const AGENTS_DASHBOARD_CSV_TABS = ["overview", "email", "whatsapp", "pinterest", "timeline"] as const;
export type AgentsDashboardCsvTab = (typeof AGENTS_DASHBOARD_CSV_TABS)[number];

/** Rows for one tab's CSV export (header first). Dates are store-timezone day keys or ISO instants. */
export async function buildAgentsDashboardCsvRows(
  shop: string,
  tab: AgentsDashboardCsvTab,
  options: QueryOptions & { identifiers?: TimelineIdentifiers; admin?: AdminGraphql | null },
): Promise<unknown[][]> {
  if (tab === "overview") {
    const { rows, currency } = await loadAgentsOverview(shop, options);
    return [
      ["agent", "status", "last_activity", "package_revision", "interactions", "interactions_7d", "interactions_30d", `revenue_${options.range}d`, "currency", "open_errors"],
      ...rows.map((r) => [r.agent, r.status, r.lastActivityAt ? formatInStoreTimezone(r.lastActivityAt, options.timezone) : "", r.packageRevision ?? "", r.interactionsLabel, r.interactions7, r.interactions30, r.revenue, currency ?? "", r.openErrors]),
    ];
  }
  if (tab === "email") {
    const report = await loadEmailAgentReport(shop, options);
    return [
      ["workflow_id", "step_id", "sent", "delivered", "opened_unique", "clicked_unique", "unsubscribed", "bounced", "delivery_rate_pct", "open_rate_pct", "click_rate_pct", "unsubscribe_rate_pct", "bounce_rate_pct", "orders", "revenue"],
      ...report.steps.map((r) => [r.workflowId, r.stepId, r.sent, r.delivered, r.opened, r.clicked, r.unsubscribed, r.bounced, pct(r.deliveryRate), pct(r.openRate), pct(r.clickRate), pct(r.unsubscribeRate), pct(r.bounceRate), r.orders, r.revenue]),
    ];
  }
  if (tab === "whatsapp") {
    const report = await loadWhatsAppAgentReport(shop, options);
    return [
      ["day", "conversations", "messages_in", "messages_out"],
      ...report.series.days.map((day, i) => [day, report.series.conversations[i], report.series.messagesIn[i], report.series.messagesOut[i]]),
      [],
      ["node", "entered", "last_node_conversations", "drop_off_pct"],
      ...report.nodes.map((n) => [n.node, n.entered, n.lastNodeConversations, pct(n.dropOffRate)]),
    ];
  }
  if (tab === "pinterest") {
    const report = await loadPinterestAgentReport(shop, options);
    return [
      ["day", "impressions", "saves", "outbound_clicks"],
      ...report.series.days.map((day, i) => [day, report.series.impressions[i], report.series.saves[i], report.series.clicks[i]]),
    ];
  }
  const timeline = await loadCustomerTimeline(shop, options.identifiers ?? {}, options);
  return [
    ["occurred_at", "agent", "type", "workflow_id", "step_id", "order_id", "revenue", "currency", "detail"],
    ...timeline.events.map((e) => [formatInStoreTimezone(e.occurredAt, options.timezone), e.agent, e.type, e.workflowId ?? "", e.stepId ?? "", e.orderId ?? "", e.revenue ?? "", e.currency ?? "", e.detail]),
  ];
}
