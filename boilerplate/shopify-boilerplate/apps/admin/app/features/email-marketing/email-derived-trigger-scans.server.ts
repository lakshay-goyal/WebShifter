/** Daily derivation of customer.inactive, customer.unengaged and customer.birthday (bounded, paginated, idempotent). */
// Each derived enrollment has a period subject (customer:<id>:<lastOrderId|anchor date|year>), so re-running a scan
// the same day is a no-op. Run once a day via POST /api/email-automation/worker with {"mode":"derive"}.
import db from "../../db.server";
import { unauthenticated } from "../../shopify.server";
import {
  enrollVerifiedEmailEvent,
  type AuthenticatedEmailAutomationEvent,
} from "./email-sequence-enrollment-and-delivery.server";
import {
  readEmailTriggerDerivationDays,
  validateEmailAutomationRuntimePackage,
} from "./email-workflow-package-validation";
import {
  loadStoredEmailRuntimeSettings,
  resolveEmailRuntimeSettings,
} from "../email-engine/email-runtime-settings.server";
import { zonedEmailClock } from "./email-runtime-template-renderer";

type Graphql = (query: string, variables: Record<string, unknown>) => Promise<unknown>;
const MAX_PAGES = 40;
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (c: { y: number; mo: number; d: number }) => `${c.y}-${pad(c.mo)}-${pad(c.d)}`;
const numeric = (gid: string) => gid.split("/").pop() || "";

export const READ_EMAIL_INACTIVE_ORDERS_QUERY = `#graphql
query EmailInactiveOrders($query: String!, $after: String) {
  orders(first: 100, after: $after, query: $query, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { id createdAt customer { id lastOrder { id } } }
  }
}`;
export const READ_EMAIL_BIRTHDAY_CUSTOMERS_QUERY = `#graphql
query EmailBirthdayCustomers($after: String) {
  customers(first: 250, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id birthDate: metafield(namespace: "facts", key: "birth_date") { value } }
  }
}`;
type Page<T> = { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: T[] };

/** True when a YYYY-MM-DD birth date falls on the given calendar day (Feb 29 celebrates on Feb 28 in common years). */
export function isEmailBirthdayToday(birthDate: string, today: { y: number; mo: number; d: number }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!m) return false;
  const [mo, d] = [Number(m[2]), Number(m[3])];
  const leap = (today.y % 4 === 0 && today.y % 100 !== 0) || today.y % 400 === 0;
  if (mo === 2 && d === 29 && !leap) return today.mo === 2 && today.d === 28;
  return mo === today.mo && d === today.d;
}

/** Customers whose last marketing engagement (or first send) is older than `days` and who still receive email. */
export function findUnengagedEmailCustomers(
  messages: { customerId: string; sentAt: number | null; lastOpenedAt: number | null; lastClickedAt: number | null }[],
  days: number,
  now: number,
) {
  const byCustomer = new Map<string, { firstSent: number; lastEngaged: number }>();
  for (const m of messages) {
    if (!m.customerId || !m.sentAt) continue;
    const row = byCustomer.get(m.customerId) || { firstSent: Infinity, lastEngaged: 0 };
    row.firstSent = Math.min(row.firstSent, m.sentAt);
    row.lastEngaged = Math.max(row.lastEngaged, m.lastOpenedAt || 0, m.lastClickedAt || 0);
    byCustomer.set(m.customerId, row);
  }
  const cutoff = now - days * DAY;
  return [...byCustomer.entries()]
    .filter(([, r]) => r.firstSent <= cutoff && r.lastEngaged < cutoff)
    .map(([customerId, r]) => ({
      customerId,
      anchor: new Date(Math.max(r.firstSent, r.lastEngaged)).toISOString().slice(0, 10),
      lastEngagedAt: r.lastEngaged ? new Date(r.lastEngaged).toISOString() : "",
    }));
}

export async function deriveDailyEmailTriggers(
  shop: string,
  deps: { graphql?: Graphql; database?: typeof db; now?: () => number } = {},
) {
  const database = deps.database || db;
  const now = (deps.now || Date.now)();
  const installed = await database.emailAutomationPackage.findUnique({ where: { shop } });
  const result = { inactive: 0, unengaged: 0, birthday: 0 };
  if (!installed?.active) return result;
  const bundle = validateEmailAutomationRuntimePackage(JSON.parse(installed.payload));
  const settings = resolveEmailRuntimeSettings(
    bundle.delivery,
    process.env,
    await loadStoredEmailRuntimeSettings(shop, database),
  );
  const enabled = (event: string) => bundle.workflows.filter((w) => w.enabled !== false && w.trigger.event === event);
  const graphql =
    deps.graphql ||
    (async (query: string, variables: Record<string, unknown>) => {
      const { admin } = await unauthenticated.admin(shop);
      const response = await admin.graphql(query, { variables });
      const body = (await response.json()) as { data?: unknown; errors?: unknown[] };
      if (!response.ok || body.errors?.length) throw new Error("Admin API scan failed");
      return body.data;
    });
  const enroll = async (event: AuthenticatedEmailAutomationEvent) => enrollVerifiedEmailEvent(event, database);
  const today = zonedEmailClock(now, settings.timezone);

  // customer.inactive: orders placed exactly N store-local days ago whose customer has not ordered since.
  for (const days of new Set(enabled("customer.inactive").map(readEmailTriggerDerivationDays))) {
    if (!days) continue;
    const day = isoDay(zonedEmailClock(now - days * DAY, settings.timezone));
    let after: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = (await graphql(READ_EMAIL_INACTIVE_ORDERS_QUERY, {
        query: `created_at:${day}`,
        after,
      })) as { orders?: Page<{ id: string; createdAt: string; customer?: { id: string; lastOrder?: { id: string } | null } | null }> };
      for (const order of data?.orders?.nodes || []) {
        if (!order.customer || order.customer.lastOrder?.id !== order.id) continue;
        result.inactive += await enroll({
          shop,
          customerId: order.customer.id,
          event: "customer.inactive",
          subject: `customer:${numeric(order.customer.id)}:${numeric(order.id)}`,
          timestamp: now,
          values: {
            "customer.last_order_at": order.createdAt,
            "customer.days_since_last_order": String(days),
          },
        });
      }
      if (!data?.orders?.pageInfo.hasNextPage) break;
      after = data.orders.pageInfo.endCursor;
    }
  }

  // customer.unengaged: from the delivery ledger (requires provider open/click tracking).
  const unengaged = enabled("customer.unengaged");
  if (unengaged.length) {
    const rows = await database.marketingRecord.findMany({
      where: { shop, kind: "email" },
      orderBy: { createdAt: "desc" },
      take: 20_000,
      select: { payload: true },
    });
    const messages = rows.map((r) => {
      const m = JSON.parse(r.payload) as Record<string, unknown>;
      return {
        customerId: String(m.customerId || ""),
        sentAt: typeof m.sentAt === "number" ? m.sentAt : null,
        lastOpenedAt: typeof m.lastOpenedAt === "number" ? m.lastOpenedAt : null,
        lastClickedAt: typeof m.lastClickedAt === "number" ? m.lastClickedAt : null,
      };
    });
    for (const days of new Set(unengaged.map(readEmailTriggerDerivationDays))) {
      if (!days) continue;
      for (const c of findUnengagedEmailCustomers(messages, days, now)) {
        if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(c.customerId)) continue;
        result.unengaged += await enroll({
          shop,
          customerId: c.customerId,
          event: "customer.unengaged",
          subject: `customer:${numeric(c.customerId)}:${c.anchor}`,
          timestamp: now,
          values: { "customer.last_engaged_at": c.lastEngagedAt },
        });
      }
    }
  }

  // customer.birthday: customer metafield facts.birth_date (YYYY-MM-DD), compared in the store timezone.
  if (enabled("customer.birthday").length) {
    let after: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = (await graphql(READ_EMAIL_BIRTHDAY_CUSTOMERS_QUERY, { after })) as {
        customers?: Page<{ id: string; birthDate?: { value: string } | null }>;
      };
      for (const customer of data?.customers?.nodes || []) {
        const birthDate = customer.birthDate?.value || "";
        if (!isEmailBirthdayToday(birthDate, today)) continue;
        result.birthday += await enroll({
          shop,
          customerId: customer.id,
          event: "customer.birthday",
          subject: `customer:${numeric(customer.id)}:${today.y}`,
          timestamp: now,
          values: { "customer.birth_date": birthDate },
        });
      }
      if (!data?.customers?.pageInfo.hasNextPage) break;
      after = data.customers.pageInfo.endCursor;
    }
  }
  return result;
}
