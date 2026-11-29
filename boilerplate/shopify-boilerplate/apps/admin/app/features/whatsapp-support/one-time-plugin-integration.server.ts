/** One-time WhatsApp chatbot hooks discovered by app/lib/optional-plugin-hooks.server.ts. Deleting this plugin
 * folder leaves the engine (inbox, campaigns, STOP/START) working with no automation. */
import type { OptionalPluginLifecycleHooks } from "../../lib/optional-plugin-hooks.server";
import { createWhatsAppChatbotConversationAutomation } from "./whatsapp-workflow-and-message-orchestration.server";

export const whatsAppConversationAutomation: NonNullable<
  OptionalPluginLifecycleHooks["whatsAppConversationAutomation"]
> = createWhatsAppChatbotConversationAutomation();

/** /app/agent-packages: the chatbot flow draft. */
export { whatsAppAgentPackageKind as agentPackageKind } from "./whatsapp-agent-package-kind.server";
