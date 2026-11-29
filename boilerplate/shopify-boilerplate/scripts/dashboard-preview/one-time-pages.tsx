/**
 * One-time plugin pages for the local dashboard preview. A premium client has no one-time plugin code:
 * .agents/harness/scaffold.py --tier premium replaces this file with an empty list.
 */
import EmailEditor from "../../apps/admin/app/features/email-marketing/EmailTemplateAndSequenceEditorPage";
import EmailSettings from "../../apps/admin/app/features/email-marketing/EmailAutomationSettingsPage";
import WhatsAppChatbot from "../../apps/admin/app/features/whatsapp-support/WhatsAppSupportDashboardPage";
import Pinterest from "../../apps/admin/app/features/pinterest-engine/PinterestAgentDashboardPage";

export const oneTimePages = [
  ["/app/email-editor", EmailEditor],
  ["/app/email-automation", EmailSettings],
  ["/app/whatsapp", WhatsAppChatbot],
  ["/app/pinterest-agent", Pinterest],
] as const;
