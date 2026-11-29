/** Stable URL entry (/app/whatsapp-inbox); screen and server request handling live in the WhatsApp engine. */
export {
  loader,
  action,
} from "../features/whatsapp-engine/whatsapp-connection-and-inbox-dashboard-request-handlers.server";
export { default } from "../features/whatsapp-engine/WhatsAppConnectionAndInboxDashboardPage";
