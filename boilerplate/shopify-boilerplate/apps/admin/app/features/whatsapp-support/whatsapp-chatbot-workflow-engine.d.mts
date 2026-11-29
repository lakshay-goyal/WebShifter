import type {
  WhatsAppChatbotOptionSelection,
  WhatsAppCloudApiMessagePayload,
  WhatsAppConversationState,
  WhatsAppCustomerInteractionEvent,
  WhatsAppPendingLookup,
  WhatsAppRuntimeSettings,
  WhatsAppTurnOutgoing,
} from "../whatsapp-engine/whatsapp-cloud-messaging.mjs";
export type {
  WhatsAppChatbotOptionSelection,
  WhatsAppCloudApiMessagePayload,
  WhatsAppConsentEvidence,
  WhatsAppConversationState,
  WhatsAppCustomerInteractionEvent,
  WhatsAppPendingLookup,
  WhatsAppRuntimeSettings,
  WhatsAppTurnOutgoing,
  WhatsAppWebhookEvent,
} from "../whatsapp-engine/whatsapp-cloud-messaging.mjs";
export {
  DEFAULT_WHATSAPP_RUNTIME_SETTINGS,
  DEFAULT_WHATSAPP_STOP_KEYWORDS,
  buildWhatsAppCloudApiMessagePayload,
  canSendWhatsAppCustomerServiceReply,
  matchesWhatsAppKeyword,
  normalizeWhatsAppRuntimeSettings,
  parseMetaWhatsAppWebhookEvents,
  redactSensitiveWhatsAppCustomerText,
  resolveWhatsAppMessageDeliveryStatus,
  sanitizeWhatsAppCustomerFirstName,
} from "../whatsapp-engine/whatsapp-cloud-messaging.mjs";
export interface WhatsAppMessageTemplateVariable {
  name: string;
  source: "fact" | "runtime";
  fact_id?: string;
  runtime_key?: string;
  max_length: number;
  sensitive: false;
  example?: string;
}
export interface WhatsAppChatbotMessageTemplate {
  id: string;
  locale: string;
  kind: "text" | "buttons" | "list";
  body: string;
  labels: Record<string, string>;
  list_button?: string;
  variables: WhatsAppMessageTemplateVariable[];
  fact_ids: string[];
}
export interface WhatsAppChatbotStep {
  id: string;
  type:
    "message" | "menu" | "input" | "lookup" | "decision" | "handoff" | "end";
  message_id?: string;
  next?: string;
  options?: { id: string; to: string; locale?: string }[];
  outcomes?: Record<string, string>;
  capture?: {
    field: string;
    validation: "reference" | "short_text";
    max_length: number;
  };
  max_attempts?: number;
  capability?: string;
  lookup?: "order_status";
  inputs?: { order_number?: string; email?: string };
}
export interface WhatsAppChatbotWorkflowPackage {
  version: "1.0.0";
  profile: {
    name?: string;
    languages: string[];
    default_language: string;
    facts: { id: string; text: string; status: "confirmed" }[];
  };
  graph: {
    entry: string;
    handlers: Record<string, string>;
    keywords: Record<string, string[]>;
    nodes: WhatsAppChatbotStep[];
    max_auto_steps: number;
  };
  messages: WhatsAppChatbotMessageTemplate[];
  templates: unknown[];
  meta?: {
    tenant?: string;
    package_revision?: string;
    agent?: { name: string; version: string };
    generated_at?: string;
    runtime_profile?: "whatsapp/1" | "whatsapp/2";
  };
}
export interface WhatsAppTurnOptions {
  revision?: string;
  token: string;
  now?: number;
  settings?: Partial<WhatsAppRuntimeSettings>;
  context?: { customer_first_name?: string; locale?: string };
  lookups?: { order_status?: boolean };
  contact?: string;
}
export interface WhatsAppTurnResult {
  conversation: WhatsAppConversationState;
  outgoing: WhatsAppTurnOutgoing[];
  transitions: string[];
  lookup?: WhatsAppPendingLookup;
}
export function validateWhatsAppChatbotWorkflowPackage(
  input: unknown,
): WhatsAppChatbotWorkflowPackage;
export function renderWhatsAppChatbotMessage(
  bundle: WhatsAppChatbotWorkflowPackage,
  node: WhatsAppChatbotStep,
  locale: string,
  values?: Record<string, string>,
): WhatsAppChatbotMessageTemplate;
export function advanceWhatsAppChatbotConversation(
  bundle: WhatsAppChatbotWorkflowPackage,
  previous: WhatsAppConversationState | null,
  event: WhatsAppCustomerInteractionEvent,
  options: WhatsAppTurnOptions,
): WhatsAppTurnResult;
export function expireIdleWhatsAppChatbotConversation(
  bundle: WhatsAppChatbotWorkflowPackage,
  conversation: WhatsAppConversationState | null,
  options: WhatsAppTurnOptions,
): WhatsAppTurnResult;
export const WHATSAPP_RUNTIME_PROFILE: "whatsapp/2";
export const WHATSAPP_RUNTIME_LIMITS: Readonly<Record<string, number>>;
export const WHATSAPP_RUNTIME_VARIABLE_KEYS: readonly string[];
export const WHATSAPP_RUNTIME_LOOKUPS: Readonly<Record<string, unknown>>;
export function isWithinWhatsAppBusinessHours(
  hours: WhatsAppRuntimeSettings["business_hours"],
  now?: number,
): boolean;
export function resolveSupportedWhatsAppLocale(
  languages: string[],
  candidate: unknown,
): string | null;
export function buildWhatsAppRuntimeVariableValues(
  bundle: WhatsAppChatbotWorkflowPackage,
  conversation: WhatsAppConversationState | null,
  settings: WhatsAppRuntimeSettings,
  context?: { customer_first_name?: string },
): Record<string, string>;

export function resolveAuthoritativeWhatsAppOptionSelection(
  bundle: WhatsAppChatbotWorkflowPackage | null,
  previous: WhatsAppConversationState | null,
  event: WhatsAppCustomerInteractionEvent,
): WhatsAppChatbotOptionSelection | null;
