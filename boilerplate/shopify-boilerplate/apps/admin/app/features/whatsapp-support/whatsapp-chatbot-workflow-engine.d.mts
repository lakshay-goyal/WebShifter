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
export interface WhatsAppRuntimeSettings {
  business_hours: {
    timezone: string;
    weekly: Partial<
      Record<"sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat", [string, string][]>
    >;
  } | null;
  session_timeout_minutes: number;
  stop_confirmation: string;
  start_keywords: string[];
  order_lookup_enabled: boolean;
  store_name: string;
}
export interface WhatsAppConsentEvidence {
  status: "opted_out" | "opted_in";
  at: number;
  source: "keyword";
  keyword: string;
}
export interface WhatsAppPendingLookup {
  node: string;
  lookup: "order_status";
  inputs: { order_number?: string; email?: string };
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
export interface WhatsAppTurnOutgoing {
  node: string;
  body: string;
  payload: WhatsAppCloudApiMessagePayload;
  epoch: number;
  purpose?: "opt_out_confirmation";
}
export interface WhatsAppTurnResult {
  conversation: WhatsAppConversationState;
  outgoing: WhatsAppTurnOutgoing[];
  transitions: string[];
  lookup?: WhatsAppPendingLookup;
}
export interface WhatsAppConversationState {
  id?: string;
  contact?: string;
  revision: string;
  node: string;
  status:
    | "bot_active"
    | "waiting_for_human"
    | "human_active"
    | "closed"
    | "suppressed";
  locale: string;
  attempts: Record<string, number>;
  values: Record<string, string>;
  epoch: number;
  lastCustomerAt: number;
  lastProcessedAt: number;
  assignedTo: string;
  resolution: string;
  choiceToken?: string;
  localeSource?: "customer" | "profile" | "default";
  vars?: Record<string, string>;
  consent?: WhatsAppConsentEvidence | null;
  idleHandledAt?: number;
  pendingLookup?: WhatsAppPendingLookup;
}
export interface WhatsAppCustomerInteractionEvent {
  kind: string;
  metadata?: {
    providerType: string;
    mediaId: string;
    fileName: string;
    templateButtonPayload: string;
  };
  text?: string;
  choice?: string;
  context?: string;
  contact: string;
  timestamp: number;
  profileName?: string;
  outcome?: string;
  values?: Record<string, string>;
}
export interface WhatsAppCloudApiMessagePayload {
  messaging_product: string;
  recipient_type: string;
  to?: string;
  recipient?: string;
  type: string;
  template?: {
    name: string;
    language: { code: string };
    components?: unknown[];
  };
  text?: { body: string; preview_url?: boolean };
  interactive?: {
    type: string;
    body: { text: string };
    action: {
      buttons?: { type: string; reply: { id: string; title: string } }[];
      button?: string;
      sections?: { rows: { id: string; title: string }[] }[];
    };
  };
}
export interface WhatsAppWebhookEvent {
  kind: "inbound" | "status";
  id: string;
  account?: string;
  contact?: string;
  phone?: string;
  userId?: string;
  timestamp: number;
  event?: WhatsAppCustomerInteractionEvent;
  providerId?: string;
  status?: string;
  errorCode?: number | null;
}
export function validateWhatsAppChatbotWorkflowPackage(
  input: unknown,
): WhatsAppChatbotWorkflowPackage;
export function redactSensitiveWhatsAppCustomerText(text: unknown): string;
export function canSendWhatsAppCustomerServiceReply(
  conversation: WhatsAppConversationState,
  now?: number,
): boolean;
export function renderWhatsAppChatbotMessage(
  bundle: WhatsAppChatbotWorkflowPackage,
  node: WhatsAppChatbotStep,
  locale: string,
  values?: Record<string, string>,
): WhatsAppChatbotMessageTemplate;
export function buildWhatsAppCloudApiMessagePayload(
  message: WhatsAppChatbotMessageTemplate,
  recipient: string,
  token?: string,
): WhatsAppCloudApiMessagePayload;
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
export const DEFAULT_WHATSAPP_RUNTIME_SETTINGS: Readonly<WhatsAppRuntimeSettings>;
export function normalizeWhatsAppRuntimeSettings(
  input?: Partial<WhatsAppRuntimeSettings> | null,
): WhatsAppRuntimeSettings;
export function isWithinWhatsAppBusinessHours(
  hours: WhatsAppRuntimeSettings["business_hours"],
  now?: number,
): boolean;
export function resolveSupportedWhatsAppLocale(
  languages: string[],
  candidate: unknown,
): string | null;
export function sanitizeWhatsAppCustomerFirstName(name: unknown): string;
export function buildWhatsAppRuntimeVariableValues(
  bundle: WhatsAppChatbotWorkflowPackage,
  conversation: WhatsAppConversationState | null,
  settings: WhatsAppRuntimeSettings,
  context?: { customer_first_name?: string },
): Record<string, string>;
export function parseMetaWhatsAppWebhookEvents(
  input: unknown,
  wabaId: string,
  phoneId: string,
  now?: number,
): WhatsAppWebhookEvent[];
export function resolveWhatsAppMessageDeliveryStatus(
  current: string,
  incoming: string,
): string;

export interface WhatsAppChatbotOptionSelection {
  wireId: string;
  contextId: string;
  sourceNode: string;
  revision: string;
  accepted: boolean;
  optionId: string | null;
  label: string;
  destination: string | null;
}
export function resolveAuthoritativeWhatsAppOptionSelection(
  bundle: WhatsAppChatbotWorkflowPackage | null,
  previous: WhatsAppConversationState | null,
  event: WhatsAppCustomerInteractionEvent,
): WhatsAppChatbotOptionSelection | null;
