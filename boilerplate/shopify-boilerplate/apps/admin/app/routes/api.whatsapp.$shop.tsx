import { createVerifiedWhatsAppWebhookRouteHandlers } from "../features/whatsapp-engine/whatsapp-webhook-request-handlers.server";
const handlers = createVerifiedWhatsAppWebhookRouteHandlers();
export const loader = handlers.loader;
export const action = handlers.action;
