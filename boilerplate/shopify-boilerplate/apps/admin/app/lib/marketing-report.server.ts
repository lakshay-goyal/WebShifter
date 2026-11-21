import db from "../db.server";
import { MarketingStore } from "./marketing-store.server";
import { WhatsAppStore } from "./whatsapp/store.server";
import { timeMetrics, type EmailMessage } from "./marketing.server";
export async function incomingRows(shop: string, f: ReturnType<typeof reportFilter>, offset: number, limit = 50) {
  const rows = await db.$queryRaw<{id: string; payload: string}[]>`SELECT id,payload FROM MarketingRecord
    WHERE shop=${shop} AND kind='incoming' AND (${f.customer}='' OR parent=${f.customer})
    AND createdAt>=${f.from} AND createdAt<=${f.to} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`;
  return rows.map(row => ({id: row.id, value: JSON.parse(row.payload)}));
}
export function reportFilter(url: URL) {
  const to = url.searchParams.get("to")
    ? Date.parse(url.searchParams.get("to")! + "T23:59:59.999Z")
    : Date.now();
  const from = url.searchParams.get("from")
    ? Date.parse(url.searchParams.get("from")! + "T00:00:00Z")
    : to - 30 * 86400000;
  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to)
    throw new Response("Invalid date range", { status: 400 });
  const customer = (url.searchParams.get("customer") || "").slice(0, 200),
    workflow = (url.searchParams.get("workflow") || "").slice(0, 100);
  const page = Math.max(
    0,
    Math.min(100000, Number(url.searchParams.get("page")) || 0),
  );
  return { from, to, customer, workflow, page: Math.floor(page) };
}
export async function emailRows(
  shop: string,
  f: ReturnType<typeof reportFilter>,
  offset: number,
  limit = 50,
) {
  const rows = await db.$queryRaw<
    { payload: string }[]
  >`SELECT payload FROM MarketingRecord WHERE shop=${shop} AND kind='email'
    AND (${f.customer}='' OR parent=${f.customer}) AND (${f.workflow}='' OR json_extract(payload,'$.workflowId')=${f.workflow})
    AND createdAt>=${f.from} AND createdAt<=${f.to} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`;
  return rows.map((r) => {
    const m = JSON.parse(r.payload) as EmailMessage;
    return { ...m, ...timeMetrics(m) };
  });
}
export async function marketingReport(
  shop: string,
  f: ReturnType<typeof reportFilter>,
  selected: string,
) {
  const [messages, counts, campaigns, buttons, paths, grants, links] =
    await Promise.all([
      emailRows(shop, f, f.page * 50),
      db.$queryRaw<
        Record<string, bigint | number | null>[]
      >`SELECT COUNT(*) total,
      SUM(CASE WHEN json_extract(payload,'$.sentAt') IS NOT NULL THEN 1 ELSE 0 END) sent,
      SUM(CASE WHEN json_extract(payload,'$.deliveredAt') IS NOT NULL THEN 1 ELSE 0 END) delivered,
      SUM(CASE WHEN json_extract(payload,'$.firstOpenedAt') IS NOT NULL THEN 1 ELSE 0 END) opened,
      SUM(CASE WHEN json_extract(payload,'$.clicks')>0 THEN 1 ELSE 0 END) clicked,
      SUM(CASE WHEN json_extract(payload,'$.bounced')=1 THEN 1 ELSE 0 END) bounced,
      SUM(CASE WHEN json_extract(payload,'$.complained')=1 THEN 1 ELSE 0 END) complained
      FROM MarketingRecord WHERE shop=${shop} AND kind='email' AND (${f.customer}='' OR parent=${f.customer})
      AND (${f.workflow}='' OR json_extract(payload,'$.workflowId')=${f.workflow}) AND createdAt>=${f.from} AND createdAt<=${f.to}`,
      db.$queryRaw<
        { workflow: string; total: bigint; opened: bigint; clicked: bigint }[]
      >`SELECT json_extract(payload,'$.workflowId') workflow,COUNT(*) total,
      SUM(CASE WHEN json_extract(payload,'$.firstOpenedAt') IS NOT NULL THEN 1 ELSE 0 END) opened,
      SUM(CASE WHEN json_extract(payload,'$.clicks')>0 THEN 1 ELSE 0 END) clicked FROM MarketingRecord WHERE shop=${shop} AND kind='email'
      AND (${f.customer}='' OR parent=${f.customer}) AND (${f.workflow}='' OR json_extract(payload,'$.workflowId')=${f.workflow})
      AND createdAt>=${f.from} AND createdAt<=${f.to} GROUP BY json_extract(payload,'$.workflowId')`,
      db.$queryRaw<
        {
          node: string;
          optionId: string;
          label: string;
          accepted: number;
          count: bigint;
        }[]
      >`SELECT json_extract(payload,'$.sourceNode') node,
      json_extract(payload,'$.selection.optionId') optionId,json_extract(payload,'$.selection.label') label,json_extract(payload,'$.selection.accepted') accepted,COUNT(*) count
      FROM WhatsAppRecord WHERE shop=${shop} AND kind='interaction' AND json_extract(payload,'$.kind')='choice' AND createdAt>=${f.from} AND createdAt<=${f.to}
      AND (${f.customer}='' OR parent IN (SELECT id FROM MarketingRecord WHERE shop=${shop} AND kind='link' AND parent=${f.customer}))
      GROUP BY json_extract(payload,'$.sourceNode'),json_extract(payload,'$.selection.optionId'),json_extract(payload,'$.selection.label'),json_extract(payload,'$.selection.accepted')`,
      db.$queryRaw<
        { source: string; destination: string; count: bigint }[]
      >`SELECT json_extract(payload,'$.sourceNode') source,json_extract(payload,'$.destinationNode') destination,COUNT(*) count
      FROM WhatsAppRecord WHERE shop=${shop} AND kind='interaction' AND createdAt>=${f.from} AND createdAt<=${f.to}
      AND (${f.customer}='' OR parent IN (SELECT id FROM MarketingRecord WHERE shop=${shop} AND kind='link' AND parent=${f.customer}))
      GROUP BY json_extract(payload,'$.sourceNode'),json_extract(payload,'$.destinationNode')`,
      new MarketingStore(shop).list<{ userId: string }>(
        "grant",
        undefined,
        1000,
      ),
      new MarketingStore(shop).list<{
        conversationId: string;
        customerId: string;
        method: string;
      }>("link", f.customer || undefined, 50, f.page * 50),
    ]);
  const store = new MarketingStore(shop);
  const chosen = selected
    ? await store.get<EmailMessage>(`email:${selected}`)
    : null;
  const events = chosen ? await store.list("event", chosen.id, 50) : [];

  return {
    filters: f,
    messages: messages.map(({ html: _html, text: _text, ...m }) => m),
    counts: Object.fromEntries(
      Object.entries(counts[0] || {}).map(([k, v]) => [k, Number(v || 0)]),
    ),
    campaigns: campaigns.map((c) => ({
      ...c,
      total: Number(c.total),
      opened: Number(c.opened),
      clicked: Number(c.clicked),
    })),
    buttons: buttons.map((b) => ({ ...b, count: Number(b.count) })),
    paths: paths.map((p) => ({ ...p, count: Number(p.count) })),
    grants: grants.map((g) => g.value),
    links: links.map((l) => l.value),
    chosen: chosen ? { ...chosen, html: "", ...timeMetrics(chosen) } : null,
    events: events.map((e) => e.value),
    eventPageLimit: 50,
  };
}
