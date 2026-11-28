/** Run bounded email history retention, pending-event reconciliation, incoming-query retrieval and Shopify summary synchronization. */
import db from "../../db.server";
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
import { EmailMessageHistoryLedger } from "./email-message-history-ledger.server";
import { retrieveNextPendingIncomingEmailBody } from "./incoming-email-query-capture.server";
import { getEmailDeliveryCredentials } from "../email-marketing/email-runtime-settings.server";
import { saveAndVerifyShopifyCustomerMarketingSummary } from "./shopify-customer-summary-synchronization.server";
export async function runMarketingHistoryRetentionAndSynchronization(
  shop: string,
) {
  const store = new MarketingHistoryRecordRepository(shop),
    settings = await store.findRecordById<{
      retentionDays: number;
      nativeSync?: boolean;
    }>("settings");
  const cutoff = Date.now() - (settings?.retentionDays || 365) * 86400000;
  const cursor = (await store.findRecordById<{
    email: number;
    receipt: number;
  }>("maintenance-cursor")) || { email: 0, receipt: 0 };
  const ledger = new EmailMessageHistoryLedger(shop);
  const messages = await store.listRecords<any>(
    "email",
    undefined,
    100,
    cursor.email,
  );
  let removed = 0;
  for (const row of messages)
    if (row.value.createdAt < cutoff) {
      await ledger.eraseEmailMessageAndEngagementHistory(row.value);
      removed++;
    }
  cursor.email =
    messages.length < 100 ? 0 : cursor.email + messages.length - removed;
  const receipts = await store.listRecords<any>(
    "receipt",
    undefined,
    100,
    cursor.receipt,
  );
  removed = 0;
  for (const row of receipts) {
    if (row.value.receivedAt < Date.now() - 14 * 86400000) {
      await store.deleteRecordById(row.id);
      removed++;
    } else {
      await ledger.applyPendingEventsForProviderEmail(row.value.providerId);
      if (
        !(await store.listRecords("receipt", row.value.providerId, 1000)).some(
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
  await store.saveRecord("maintenance-cursor", "maintenance", "", cursor);
  for (const kind of ["incoming", "link-code", "link-rate"]) {
    const cursorKey = `cleanup:${kind}`,
      position = (await store.findRecordById<{ offset: number }>(
        cursorKey,
      )) || {
        offset: 0,
      };
    const rows = await store.listRecords<any>(
      kind,
      undefined,
      100,
      position.offset,
    );
    let removed = 0;
    for (const row of rows)
      if (
        kind === "link-code"
          ? row.value.expiresAt < Date.now()
          : kind === "link-rate"
            ? row.value.at < Date.now() - 3600000
            : row.value.receivedAt < cutoff
      ) {
        await store.deleteRecordById(row.id);
        removed++;
      }
    await store.saveRecord(cursorKey, "maintenance", "", {
      offset: rows.length < 100 ? 0 : position.offset + rows.length - removed,
    });
  }
  await retrieveNextPendingIncomingEmailBody(
    store,
    (await getEmailDeliveryCredentials(shop)).resendApiKey,
  );
  if (settings?.nativeSync)
    for (const row of await db.$queryRaw<
      { id: string; parent: string }[]
    >`SELECT id,parent FROM MarketingRecord WHERE shop=${shop} AND kind='native-sync' AND json_extract(payload,'$.status')!='synced' ORDER BY updatedAt ASC LIMIT 20`) {
      try {
        await saveAndVerifyShopifyCustomerMarketingSummary(shop, row.parent);
      } catch {
        await store.saveRecord(row.id, "native-sync", row.parent, {
          status: "error",
          attemptedAt: Date.now(),
        });
      }
    }
}
