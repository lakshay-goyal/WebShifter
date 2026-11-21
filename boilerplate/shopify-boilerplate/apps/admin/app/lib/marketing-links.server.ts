import { randomBytes } from "node:crypto";
import { MarketingStore } from "./marketing-store.server";
import { digest } from "./marketing.server";
export async function issueLink(
  store: MarketingStore,
  customerId: string,
  now = Date.now(),
) {
  if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
    throw Error("Invalid customer");
  const code = randomBytes(9).toString("hex").slice(0, 12).toUpperCase();
  await store.transaction(async (tx) => {
    const rate = await tx.get<{ at: number }>(`link-rate:${customerId}`);
    if (rate && now - rate.at < 60_000)
      throw Error("Wait one minute before generating another code");
    await tx.put(`link-rate:${customerId}`, "link-rate", customerId, {
      at: now,
    });
    await tx.insert(`link-code:${digest(code)}`, "link-code", customerId, {
      customerId,
      expiresAt: now + 600_000,
    });
  });
  return { code, expiresAt: now + 600_000 };
}
export async function consumeLink(
  store: MarketingStore,
  conversationId: string,
  text: string,
  now = Date.now(),
) {
  const match = text.trim().match(/^LINK ([A-F0-9]{12})$/i);
  if (!match) return null;
  // Caller can pass the WhatsApp transaction so link consumption and transcript commit together.
  const id = `link-code:${digest(match[1].toUpperCase())}`,
    value = await store.get<{ customerId: string; expiresAt: number }>(id);
  if (!value || value.expiresAt < now) return { linked: false };
  const previous = await store.get<{ customerId: string }>(conversationId);
  await store.remove(id);
  await store.put(conversationId, "link", value.customerId, {
    conversationId,
    customerId: value.customerId,
    method: "account_code",
    at: now,
  });
  await store.put(
    `native:${value.customerId}`,
    "native-sync",
    value.customerId,
    { status: "pending", nonce: crypto.randomUUID() },
  );
  if (previous && previous.customerId !== value.customerId)
    await store.put(`native:${previous.customerId}`, "native-sync", previous.customerId, {
      status: "pending", nonce: crypto.randomUUID(),
    });
  return { linked: true };
}
