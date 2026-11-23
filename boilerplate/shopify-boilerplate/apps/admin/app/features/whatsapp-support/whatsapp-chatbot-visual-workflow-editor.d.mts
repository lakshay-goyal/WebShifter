import type { WhatsAppChatbotWorkflowPackage } from "./whatsapp-chatbot-workflow-engine.mjs";
export function mountWhatsAppChatbotWorkflowEditor(
  root: HTMLElement,
  initial: WhatsAppChatbotWorkflowPackage,
  onChange?: (bundle: WhatsAppChatbotWorkflowPackage) => void,
): { destroy(): void; getBundle(): WhatsAppChatbotWorkflowPackage };
