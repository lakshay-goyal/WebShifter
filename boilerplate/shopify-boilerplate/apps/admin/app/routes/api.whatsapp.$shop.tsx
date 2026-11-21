import { createWhatsAppHandlers } from "../lib/whatsapp/webhook.server";
const handlers = createWhatsAppHandlers();
export const loader = handlers.loader;
export const action = handlers.action;
