import { isDeepStrictEqual } from "node:util";
import { EmailLedger } from "./marketing.server";
import { fetchIncoming } from "./marketing-incoming.server";
import { unauthenticated } from "../shopify.server";
import db from "../db.server";
import { MarketingStore } from "./marketing-store.server";
export const WRITE_SUMMARY = `#graphql
mutation MarketingSummary($metafields:[MetafieldsSetInput!]!){metafieldsSet(metafields:$metafields){metafields{id} userErrors{field message code}}}`;
export const READ_SUMMARY = `#graphql
query MarketingSummaryRead($id:ID!){customer(id:$id){id marketingSummary:metafield(key:"marketing_summary"){jsonValue}}}`;
export async function nativeSummary(shop: string, customerId: string) {
  const email = await db.$queryRaw<
    {
      total: bigint;
      opened: bigint;
      clicked: bigint;
      lastSent: number | null;
    }[]
  >`SELECT COUNT(*) total,
    SUM(CASE WHEN json_extract(payload,'$.firstOpenedAt') IS NOT NULL THEN 1 ELSE 0 END) opened,
    SUM(CASE WHEN json_extract(payload,'$.clicks')>0 THEN 1 ELSE 0 END) clicked,
    MAX(json_extract(payload,'$.sentAt')) lastSent FROM MarketingRecord WHERE shop=${shop} AND kind='email' AND parent=${customerId}`;
  const whatsapp = await db.$queryRaw<
    { contacts: bigint; lastInteraction: number | null }[]
  >`SELECT COUNT(*) contacts,MAX(json_extract(payload,'$.lastCustomerAt')) lastInteraction FROM WhatsAppRecord WHERE shop=${shop} AND kind='conversation'
    AND id IN (SELECT id FROM MarketingRecord WHERE shop=${shop} AND kind='link' AND parent=${customerId})`;
  return {
    schema: "agency-marketing-summary/v1",
    updatedAt: new Date().toISOString(),
    email: {
      messages: Number(email[0]?.total || 0),
      observedOpenedMessages: Number(email[0]?.opened || 0),
      observedClickedMessages: Number(email[0]?.clicked || 0),
      lastSentAt: email[0]?.lastSent ? Number(email[0].lastSent) : null,
    },
    whatsapp: {
      linkedContacts: Number(whatsapp[0]?.contacts || 0),
      lastInteractionAt: whatsapp[0]?.lastInteraction
        ? Number(whatsapp[0].lastInteraction)
        : null,
    },
    readingDuration: null,
  };
}
export async function syncNative(
  shop: string,
  customerId: string,
  admin?: { graphql: (query: string, options?: any) => Promise<Response> },
) {
  const client = admin || (await unauthenticated.admin(shop)).admin;
  const store = new MarketingStore(shop),
    pending = await store.get(`native:${customerId}`);
  const summary = await nativeSummary(shop, customerId);
  const response = await client.graphql(WRITE_SUMMARY, {
    variables: {
      metafields: [
        {
          ownerId: customerId,
          key: "marketing_summary",
          type: "json",
          value: JSON.stringify(summary),
        },
      ],
    },
  });
  const body = await response.json();
  if (
    !response.ok ||
    body.errors?.length ||
    body.data?.metafieldsSet?.userErrors?.length ||
    !body.data?.metafieldsSet?.metafields?.[0]?.id
  )
    throw Error(
      "Customer summary could not be saved; check write_customers and the deployed metafield definition",
    );
  const readback = await client.graphql(READ_SUMMARY, {
    variables: { id: customerId },
  });
  const saved = await readback.json();
  if (
    !readback.ok ||
    saved.errors?.length ||
    !isDeepStrictEqual(
      saved.data?.customer?.marketingSummary?.jsonValue,
      summary,
    )
  )
    throw Error("Shopify customer summary readback did not match");
  await store.transaction(async (tx) => {
    if (
      JSON.stringify(await tx.get(`native:${customerId}`)) ===
      JSON.stringify(pending)
    )
      await tx.put(`native:${customerId}`, "native-sync", customerId, {
        syncedAt: Date.now(),
        status: "synced",
      });
  });
  return summary;
}
export async function maintainMarketing(shop: string) {
  const store = new MarketingStore(shop),
    settings = await store.get<{ retentionDays: number; nativeSync?: boolean }>(
      "settings",
    );
  const cutoff = Date.now() - (settings?.retentionDays || 365) * 86400000;
  const cursor = (await store.get<{ email: number; receipt: number }>(
    "maintenance-cursor",
  )) || { email: 0, receipt: 0 };
  const ledger = new EmailLedger(shop);
  const messages = await store.list<any>("email", undefined, 100, cursor.email);
  let removed = 0;
  for (const row of messages)
    if (row.value.createdAt < cutoff) {
      await ledger.eraseMessage(row.value);
      removed++;
    }
  cursor.email =
    messages.length < 100 ? 0 : cursor.email + messages.length - removed;
  const receipts = await store.list<any>(
    "receipt",
    undefined,
    100,
    cursor.receipt,
  );
  removed = 0;
  for (const row of receipts) {
    if (row.value.receivedAt < Date.now() - 14 * 86400000) {
      await store.remove(row.id);
      removed++;
    } else {
      await ledger.reconcileProvider(row.value.providerId);
      if (
        !(await store.list("receipt", row.value.providerId, 1000)).some(
          (r) => r.id === row.id,
        )
      )
        removed++;
    }
  }
  cursor.receipt =
    receipts.length < 100
      ? 0
      : Math.max(0, cursor.receipt + receipts.length - removed);
  await store.put("maintenance-cursor", "maintenance", "", cursor);
  for (const kind of ["incoming", "link-code", "link-rate"]) {
    const cursorKey = `cleanup:${kind}`,
      position = (await store.get<{ offset: number }>(cursorKey)) || {
        offset: 0,
      };
    const rows = await store.list<any>(kind, undefined, 100, position.offset);
    let removed = 0;
    for (const row of rows)
      if (
        kind === "link-code"
          ? row.value.expiresAt < Date.now()
          : kind === "link-rate"
            ? row.value.at < Date.now() - 3600000
            : row.value.receivedAt < cutoff
      ) {
        await store.remove(row.id);
        removed++;
      }
    await store.put(cursorKey, "maintenance", "", {
      offset: rows.length < 100 ? 0 : position.offset + rows.length - removed,
    });
  }
  await fetchIncoming(store, process.env.RESEND_API_KEY || "");
  if (settings?.nativeSync)
    for (const row of await db.$queryRaw<
      { id: string; parent: string }[]
    >`SELECT id,parent FROM MarketingRecord WHERE shop=${shop} AND kind='native-sync' AND json_extract(payload,'$.status')!='synced' ORDER BY updatedAt ASC LIMIT 20`) {
      try {
        await syncNative(shop, row.parent);
      } catch {
        await store.put(row.id, "native-sync", row.parent, {
          status: "error",
          attemptedAt: Date.now(),
        });
      }
    }
}
