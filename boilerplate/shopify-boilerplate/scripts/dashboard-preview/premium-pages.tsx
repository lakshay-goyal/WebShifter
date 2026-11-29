/**
 * Premium plugin pages for the local dashboard preview. A one-time client has no premium
 * plugin code: .agents/harness/scaffold.py --tier one-time replaces this file with an empty list.
 */
import Pinterest from "../../apps/admin/app/features/pinterest-engine/PinterestAgentDashboardPage";
import EmailPremium from "../../apps/admin/app/features/email-agent-premium/EmailAgentPremiumDashboardPage";
import WhatsAppPremium from "../../apps/admin/app/features/whatsapp-agent-premium/WhatsAppPremiumDashboardPage";

export const premiumPages = [
  ["/app/pinterest-agent-premium", Pinterest],
  ["/app/email-agent-premium", EmailPremium],
  ["/app/whatsapp-premium", WhatsAppPremium],
] as const;
