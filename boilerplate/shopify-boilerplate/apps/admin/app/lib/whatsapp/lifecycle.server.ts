import { WhatsAppStore } from "./store.server";
export async function uninstallWhatsApp(shop: string) {
  // Remove authorization immediately. An already accepted provider request may finish.
  await new WhatsAppStore(shop).remove("connection");
}
export async function redactWhatsAppShop(shop: string) {
  // Do not let an abandoned worker lock retain customer content. Network-result
  // commits recheck the connection inside their transaction before writing.
  await new WhatsAppStore(shop).clearTenant();
}
