/** Disable WhatsApp after app uninstall and erase shop-scoped WhatsApp records after redaction. */
import { WhatsAppConversationRecordRepository } from "./whatsapp-conversation-record-repository.server";
export async function disableWhatsAppOnShopifyAppUninstall(shop: string) {
  // Remove authorization immediately. An already accepted provider request may finish.
  await new WhatsAppConversationRecordRepository(shop).deleteRecordById(
    "connection",
  );
}
export async function eraseShopWhatsAppData(shop: string) {
  // Do not let an abandoned worker lock retain customer content. Network-result
  // commits recheck the connection inside their transaction before writing.
  await new WhatsAppConversationRecordRepository(shop).deleteAllShopRecords();
}
