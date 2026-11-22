/** Issue expiring signed-in customer codes and consume them to link an authenticated account to a WhatsApp contact. */
import { randomBytes } from "node:crypto";
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
import { hashMarketingRecordIdentifier } from "./marketing-record-identifier-hashing.server";
export async function createExpiringWhatsAppAccountLinkCode(
  store: MarketingHistoryRecordRepository,
  customerId: string,
  now = Date.now(),
) {
  if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
    throw Error("Invalid customer");
  const code = randomBytes(9).toString("hex").slice(0, 12).toUpperCase();
  await store.runInDatabaseTransaction(async (tx) => {
    const rate = await tx.findRecordById<{ at: number }>(
      `link-rate:${customerId}`,
    );
    if (rate && now - rate.at < 60_000)
      throw Error("Wait one minute before generating another code");
    await tx.saveRecord(`link-rate:${customerId}`, "link-rate", customerId, {
      at: now,
    });
    await tx.insertRecordIfMissing(
      `link-code:${hashMarketingRecordIdentifier(code)}`,
      "link-code",
      customerId,
      {
        customerId,
        expiresAt: now + 600_000,
      },
    );
  });
  return { code, expiresAt: now + 600_000 };
}
export async function verifyAndConsumeWhatsAppAccountLinkCode(
  store: MarketingHistoryRecordRepository,
  conversationId: string,
  text: string,
  now = Date.now(),
) {
  const match = text.trim().match(/^LINK ([A-F0-9]{12})$/i);
  if (!match) return null;
  // Caller can pass the WhatsApp transaction so link consumption and transcript commit together.
  const id = `link-code:${hashMarketingRecordIdentifier(match[1].toUpperCase())}`,
    value = await store.findRecordById<{
      customerId: string;
      expiresAt: number;
    }>(id);
  if (!value || value.expiresAt < now) return { linked: false };
  const previous = await store.findRecordById<{ customerId: string }>(
    conversationId,
  );
  await store.deleteRecordById(id);
  await store.saveRecord(conversationId, "link", value.customerId, {
    conversationId,
    customerId: value.customerId,
    method: "account_code",
    at: now,
  });
  await store.saveRecord(
    `native:${value.customerId}`,
    "native-sync",
    value.customerId,
    { status: "pending", nonce: crypto.randomUUID() },
  );
  if (previous && previous.customerId !== value.customerId)
    await store.saveRecord(
      `native:${previous.customerId}`,
      "native-sync",
      previous.customerId,
      {
        status: "pending",
        nonce: crypto.randomUUID(),
      },
    );
  return { linked: true };
}
