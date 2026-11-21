export interface Variable {
  name: string;
  source: "fact" | "runtime";
  fact_id?: string;
  runtime_key?: string;
  max_length: number;
  sensitive: false;
  example?: string;
}
export interface Message {
  id: string;
  locale: string;
  kind: "text" | "buttons" | "list";
  body: string;
  labels: Record<string, string>;
  list_button?: string;
  variables: Variable[];
  fact_ids: string[];
}
export interface Node {
  id: string;
  type:
    "message" | "menu" | "input" | "lookup" | "decision" | "handoff" | "end";
  message_id?: string;
  next?: string;
  options?: { id: string; to: string }[];
  outcomes?: Record<string, string>;
  capture?: {
    field: string;
    validation: "reference" | "short_text";
    max_length: number;
  };
  max_attempts?: number;
  capability?: string;
}
export interface Bundle {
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
    nodes: Node[];
    max_auto_steps: number;
  };
  messages: Message[];
  templates: unknown[];
}
export interface Conversation {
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
}
export interface CustomerEvent {
  kind: string;
  metadata?: {providerType:string;mediaId:string;fileName:string;templateButtonPayload:string};
  text?: string;
  choice?: string;
  context?: string;
  contact: string;
  timestamp: number;
}
export interface Payload {
  messaging_product: string;
  recipient_type: string;
  to?: string;
  recipient?: string;
  type: string;
  template?: {name:string;language:{code:string};components?:unknown[]};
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
export interface NormalizedEvent {
  kind: "inbound" | "status";
  id: string;
  account?: string;
  contact?: string;
  phone?: string;
  userId?: string;
  timestamp: number;
  event?: CustomerEvent;
  providerId?: string;
  status?: string;
  errorCode?: number | null;
}
export function parseBundle(input: unknown): Bundle;
export function redact(text: unknown): string;
export function canReply(conversation: Conversation, now?: number): boolean;
export function renderMessage(
  bundle: Bundle,
  node: Node,
  locale: string,
  values?: Record<string, string>,
): Message;
export function payloadFor(
  message: Message,
  recipient: string,
  token?: string,
): Payload;
export function advance(
  bundle: Bundle,
  previous: Conversation | null,
  event: CustomerEvent,
  options: { revision: string; token: string; now?: number },
): {
  conversation: Conversation;
  outgoing: { node: string; body: string; payload: Payload; epoch: number }[];
  transitions: string[];
};
export function normalizeWebhook(
  input: unknown,
  wabaId: string,
  phoneId: string,
  now?: number,
): NormalizedEvent[];
export function nextDeliveryStatus(current: string, incoming: string): string;

export interface Selection { wireId: string; contextId: string; sourceNode: string; revision: string; accepted: boolean; optionId: string | null; label: string; destination: string | null; }
export function selectionFor(bundle: Bundle | null, previous: Conversation | null, event: CustomerEvent): Selection | null;
