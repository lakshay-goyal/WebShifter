/** Types for the tier-neutral WhatsApp Cloud API messaging helpers (whatsapp-cloud-messaging.mjs). */
/** The parts of a message the Cloud API payload needs (a chatbot message template satisfies this). */
export interface WhatsAppOutgoingMessageContent {
  kind: "text" | "buttons" | "list";
  body: string;
  labels: Record<string, string>;
  list_button?: string;
}
export const DEFAULT_WHATSAPP_STOP_KEYWORDS: readonly string[];
export function normalizeWhatsAppCommandWord(word: unknown): string;
export function matchesWhatsAppKeyword(
  keywords: readonly string[] | null | undefined,
  text: unknown,
): boolean;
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
export interface WhatsAppTurnOutgoing {
  node: string;
  body: string;
  payload: WhatsAppCloudApiMessagePayload;
  epoch: number;
  purpose?: "opt_out_confirmation";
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
export function redactSensitiveWhatsAppCustomerText(text: unknown): string;
export function canSendWhatsAppCustomerServiceReply(
  conversation: WhatsAppConversationState,
  now?: number,
): boolean;
export function buildWhatsAppCloudApiMessagePayload(
  message: WhatsAppOutgoingMessageContent,
  recipient: string,
  token?: string,
): WhatsAppCloudApiMessagePayload;
export const DEFAULT_WHATSAPP_RUNTIME_SETTINGS: Readonly<WhatsAppRuntimeSettings>;
export function normalizeWhatsAppRuntimeSettings(
  input?: Partial<WhatsAppRuntimeSettings> | null,
): WhatsAppRuntimeSettings;
export function sanitizeWhatsAppCustomerFirstName(name: unknown): string;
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
