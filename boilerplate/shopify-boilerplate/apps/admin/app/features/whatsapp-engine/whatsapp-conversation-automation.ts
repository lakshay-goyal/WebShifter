/**
 * Contract between the tier-neutral WhatsApp engine and an optional conversation automation (the one-time
 * chatbot plugin implements it and contributes it through the optional plugin hook
 * `whatsAppConversationAutomation`). Without an automation every inbound message goes to the human inbox
 * (waiting_for_human) and the engine still honours STOP/START keywords.
 */
import type { WhatsAppBusinessAccountConnection } from "./whatsapp-cloud-api-client.server";
import type {
  WhatsAppChatbotOptionSelection,
  WhatsAppConversationState,
  WhatsAppRuntimeSettings,
  WhatsAppTurnOutgoing,
  WhatsAppWebhookEvent,
} from "./whatsapp-cloud-messaging.mjs";
import type { WhatsAppConversationRecordStorage } from "./whatsapp-conversation-record-repository.server";

export type WhatsAppAutomatedConversation = WhatsAppConversationState & {
  id: string;
  account: string;
  contact: string;
  phone: string;
  userId: string;
};

export type WhatsAppAutomationCustomerTurnInput = {
  conversationId: string;
  event: WhatsAppWebhookEvent;
  previous: WhatsAppAutomatedConversation | null;
  connection: WhatsAppBusinessAccountConnection | null;
};

export type WhatsAppAutomationAdvanceResult = {
  conversation: WhatsAppConversationState;
  outgoing: WhatsAppTurnOutgoing[];
  transitions: string[];
};

/** One inbound customer message as seen by the automation, prepared inside the inbound transaction. */
export interface WhatsAppAutomationCustomerTurn {
  /** Workflow revision pinned to the conversation ("" when none). */
  revisionId: string;
  /** Selection resolved against the pinned workflow; its label replaces the raw choice in the inbox. */
  selection: WhatsAppChatbotOptionSelection | null;
  /** Node and locale for a new conversation that is not automated this turn. */
  newConversation: { node: string; locale: string };
  /**
   * Keywords the engine applies when `advance` returns null (automation paused). Null means the engine
   * defaults: DEFAULT_WHATSAPP_STOP_KEYWORDS and the runtime-settings START keywords.
   */
  keywords: { stop: readonly string[]; start: readonly string[] } | null;
  packageRevision: string | null;
  handlers: Record<string, string>;
  /** Advance the conversation, or null when automation does not run this turn (the inbox handles it). */
  advance(input: {
    linking: { linked: boolean } | null;
  }): Promise<WhatsAppAutomationAdvanceResult | null>;
}

/** Per-worker-run state (for example a cached Admin API client for lookups). */
export interface WhatsAppConversationAutomationRun {
  prepareCustomerTurn(
    store: WhatsAppConversationRecordStorage,
    input: WhatsAppAutomationCustomerTurnInput,
  ): Promise<WhatsAppAutomationCustomerTurn>;
  /** Idle/expiry sweep of automated conversations; returns the number changed. */
  sweepIdleConversations(store: WhatsAppConversationRecordStorage): Promise<number>;
}

export interface WhatsAppConversationAutomation {
  startRun(input: {
    store: WhatsAppConversationRecordStorage;
    shop: string;
    settings: WhatsAppRuntimeSettings;
  }): Promise<WhatsAppConversationAutomationRun>;
  /** Extra activation requirement (for example a published workflow) and the error shown when unmet. */
  activationRequirement?: {
    isMet(store: WhatsAppConversationRecordStorage): Promise<boolean>;
    message: string;
  };
  /** Node to resume automation from after a human hand-back, or null when the pinned workflow is missing. */
  resumeNode(
    store: WhatsAppConversationRecordStorage,
    conversation: WhatsAppAutomatedConversation,
  ): Promise<string | null>;
}
