/**
 * Shopify GDPR customer privacy: assemble everything this app stores about one customer (customers/data_request),
 * persist the report so the merchant can download it, and find/erase the same footprint (customers/redact).
 * The database is injectable; nothing here logs or returns PII beyond the export itself.
 */
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  MarketingHistoryRecordRepository,
  type MarketingHistoryRecord,
} from "../marketing-history/marketing-history-record-repository.server";
import { WhatsAppConversationRecordRepository } from "../whatsapp-support/whatsapp-conversation-record-repository.server";
import { agentCustomerRefsFor } from "../agent-telemetry/agent-telemetry.server";

export const PRIVACY_EXPORT_KIND = "privacy-export";

export type CustomerPrivacyIdentifiers = {
  /** Numeric Shopify customer id or GID. */
  customerId: string | number | null | undefined;
  email?: string | null;
  phone?: string | null;
  ordersRequested?: (string | number)[];
};

export type CustomerDataExportCounts = {
  emailMessages: number;
  emailEvents: number;
  emailIncoming: number;
  emailJobs: number;
  emailSuppressions: number;
  emailActivity: number;
  backInStockSubscriptions: number;
  whatsappConversations: number;
  whatsappMessages: number;
  agentEvents: number;
};

export type CustomerDataExport = {
  requestedAt: number;
  requestId: string;
  customer: { id: string; email: string | null; phone: string | null; ordersRequested: string[] };
  counts: CustomerDataExportCounts;
  data: Record<string, unknown>;
};

type Database = PrismaClient;

export function customerGidFrom(id: string | number | null | undefined): string | null {
  if (id === null || id === undefined || id === "") return null;
  const text = String(id).trim();
  if (/^gid:\/\/shopify\/Customer\/\d+$/.test(text)) return text;
  return /^\d+$/.test(text) ? `gid://shopify/Customer/${text}` : null;
}

/** Last 10 digits, so +1 (555) 010-2000 and 5550102000 match; null when too short to compare safely. */
export function comparablePhoneDigits(phone: string | null | undefined): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : null;
}

async function listAll<T>(
  list: (limit: number, offset: number) => Promise<T[]>,
  page = 1000,
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += page) {
    const rows = await list(page, offset);
    all.push(...rows);
    if (rows.length < page) return all;
  }
}

type ConversationValue = { id: string; phone?: string; [key: string]: unknown };

/** Conversation ids linked to this customer plus unlinked conversations whose phone matches theirs. */
export async function findCustomerWhatsAppConversations(
  shop: string,
  customerGid: string,
  phone: string | null | undefined,
  database: Database = db,
) {
  const marketing = new MarketingHistoryRecordRepository(shop, database);
  const whatsapp = new WhatsAppConversationRecordRepository(shop, database);
  const linkedIds = (
    await listAll((limit, offset) => marketing.listRecords("link", customerGid, limit, offset))
  ).map((link) => link.id);
  const unlinkedIds: string[] = [];
  const wanted = comparablePhoneDigits(phone);
  if (wanted) {
    const conversations = await listAll((limit, offset) =>
      whatsapp.listRecords<ConversationValue>("conversation", undefined, limit, offset, true),
    );
    for (const conversation of conversations) {
      if (linkedIds.includes(conversation.id)) continue;
      if (comparablePhoneDigits(conversation.value?.phone) !== wanted) continue;
      // Linked to another customer: it belongs to that customer's request, not this one.
      if (await marketing.findRecordById(conversation.id)) continue;
      unlinkedIds.push(conversation.id);
    }
  }
  return { linkedIds, unlinkedIds };
}

export async function assembleCustomerDataExport(
  shop: string,
  identifiers: CustomerPrivacyIdentifiers,
  options: { database?: Database; requestId?: string; now?: number } = {},
): Promise<CustomerDataExport> {
  const database = options.database ?? db;
  const customerGid = customerGidFrom(identifiers.customerId);
  if (!customerGid) throw new Error("A customer id is required");
  const email = identifiers.email?.trim() || null;
  const phone = identifiers.phone?.trim() || null;
  const marketing = new MarketingHistoryRecordRepository(shop, database);
  const whatsapp = new WhatsAppConversationRecordRepository(shop, database);

  const emailRows = await listAll((limit, offset) =>
    marketing.listRecords<Record<string, unknown>>("email", customerGid, limit, offset, true),
  );
  const emailMessages = [];
  let emailEvents = 0;
  for (const row of emailRows) {
    const { html: _html, ...message } = row.value ?? {};
    const messageId = String(row.value?.id ?? row.id.replace(/^email:/, ""));
    const events = (
      await listAll((limit, offset) => marketing.listRecords("event", messageId, limit, offset, true))
    ).map((event) => event.value);
    emailEvents += events.length;
    emailMessages.push({ ...message, events });
  }
  const emailIncoming = (
    await listAll((limit, offset) => marketing.listRecords("incoming", customerGid, limit, offset, true))
  ).map((row) => row.value);

  const where = { shop, customerId: customerGid };
  const [jobs, suppressions, activity, backInStock] = await Promise.all([
    database.emailAutomationJob.findMany({ where, orderBy: { createdAt: "asc" } }),
    database.emailAutomationSuppression.findMany({ where }),
    database.emailAutomationActivity.findMany({ where }),
    database.emailAutomationBackInStockSubscription.findMany({ where }),
  ]);

  const { linkedIds, unlinkedIds } = await findCustomerWhatsAppConversations(
    shop,
    customerGid,
    phone,
    database,
  );
  const whatsappConversations = [];
  let whatsappMessages = 0;
  for (const [ids, linked] of [
    [linkedIds, true],
    [unlinkedIds, false],
  ] as const)
    for (const id of ids) {
      const conversation = await whatsapp.findRecordById(id);
      const messages = (
        await listAll((limit, offset) => whatsapp.listRecords("message", id, limit, offset, true))
      ).map((row) => row.value);
      whatsappMessages += messages.length;
      whatsappConversations.push({
        id,
        linkedToCustomer: linked,
        matchedBy: linked ? "customer-link" : "phone",
        conversation,
        messages,
      });
    }

  const refs = agentCustomerRefsFor(shop, [customerGid, email, phone]);
  const agentEvents = refs.length
    ? await database.agentEvent.findMany({
        where: { tenant: shop, customer_ref: { in: refs } },
        orderBy: { occurred_at: "asc" },
      })
    : [];

  const counts: CustomerDataExportCounts = {
    emailMessages: emailMessages.length,
    emailEvents,
    emailIncoming: emailIncoming.length,
    emailJobs: jobs.length,
    emailSuppressions: suppressions.length,
    emailActivity: activity.length,
    backInStockSubscriptions: backInStock.length,
    whatsappConversations: whatsappConversations.length,
    whatsappMessages,
    agentEvents: agentEvents.length,
  };
  return {
    requestedAt: options.now ?? Date.now(),
    requestId: options.requestId || randomUUID(),
    customer: {
      id: customerGid,
      email,
      phone,
      ordersRequested: (identifiers.ordersRequested ?? []).map(String),
    },
    counts,
    data: {
      email: {
        messages: emailMessages,
        incoming: emailIncoming,
        jobs,
        suppressions,
        activity,
        backInStockSubscriptions: backInStock,
      },
      whatsapp: { conversations: whatsappConversations },
      agentEvents: agentEvents.map((event) => ({
        ...event,
        attrs: safeJson(event.attrs),
      })),
    },
  };
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function privacyExportRecordId(requestId: string) {
  return `${PRIVACY_EXPORT_KIND}:${requestId}`;
}

export async function persistCustomerDataExport(
  shop: string,
  report: CustomerDataExport,
  database: Database = db,
) {
  const id = privacyExportRecordId(report.requestId);
  await new MarketingHistoryRecordRepository(shop, database).saveRecord(
    id,
    PRIVACY_EXPORT_KIND,
    report.customer.id,
    report,
  );
  return id;
}

export type PrivacyExportSummary = {
  id: string;
  customerId: string;
  requestedAt: number;
  counts: CustomerDataExportCounts;
};

export async function listCustomerDataExports(
  shop: string,
  database: Database = db,
  limit = 200,
): Promise<PrivacyExportSummary[]> {
  const rows = await new MarketingHistoryRecordRepository(shop, database).listRecords<CustomerDataExport>(
    PRIVACY_EXPORT_KIND,
    undefined,
    limit,
  );
  return rows.map((row: MarketingHistoryRecord<CustomerDataExport>) => ({
    id: row.id,
    customerId: row.parent,
    requestedAt: row.value?.requestedAt ?? row.createdAt,
    counts: row.value?.counts,
  }));
}

export async function readCustomerDataExport(shop: string, id: string, database: Database = db) {
  if (!id.startsWith(`${PRIVACY_EXPORT_KIND}:`)) return null;
  return new MarketingHistoryRecordRepository(shop, database).findRecordById<CustomerDataExport>(id);
}

/** customers/redact: stored exports contain the erased data, so they go too. */
export async function eraseCustomerDataExports(shop: string, customerGid: string, database: Database = db) {
  return database.$executeRaw`DELETE FROM MarketingRecord WHERE shop=${shop} AND kind=${PRIVACY_EXPORT_KIND} AND parent=${customerGid}`;
}
