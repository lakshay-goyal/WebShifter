/** WhatsApp chatbot's agent package kind for /app/agent-packages: import and raw-edit the chatbot flow draft. */
import {
  AgentPackageInputError,
  agentPackageErrorMessage as errorMessage,
  isAgentPackageObject,
  parseJsonWithPosition,
  type AgentPackageFieldError,
  type WhatsAppAgentPackageKindProvider,
} from "../agency-setup/agent-package-kinds.server";
import { AGENT_PACKAGE_SIZE_LIMITS } from "../agency-setup/agent-starter-packages.server";
import { WhatsAppConversationRecordRepository } from "../whatsapp-engine/whatsapp-conversation-record-repository.server";
import {
  saveWhatsAppWorkflowDraft,
  type PublishedWhatsAppWorkflowRevision,
  type WhatsAppWorkflowDraft,
} from "./whatsapp-workflow-and-message-orchestration.server";
import { validateWhatsAppChatbotWorkflowPackage } from "./whatsapp-chatbot-workflow-engine.mjs";

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/** WhatsApp validator messages often name a step id; point at that node (or the node that references it). */
export function localizeWhatsAppErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isAgentPackageObject(input)) return [{ path: "$", message: "The WhatsApp package must be a JSON object" }];
  const graph = isAgentPackageObject(input.graph) ? input.graph : null;
  const nodes = graph && Array.isArray(graph.nodes) ? graph.nodes : [];
  const ids = nodes.map((n) => (isAgentPackageObject(n) && typeof n.id === "string" ? n.id : ""));
  const unknown = /Unknown step: (\S+)/.exec(message)?.[1];
  if (unknown) {
    const index = nodes.findIndex((n) => isAgentPackageObject(n) && JSON.stringify(n).includes(`"${unknown}"`));
    if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
    return [{ path: "graph", message }];
  }
  const type = /Unsupported step type (\S+)/.exec(message)?.[1];
  if (type) {
    const index = nodes.findIndex((n) => isAgentPackageObject(n) && String(n.type) === type);
    if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
  }
  const words = new Set(message.split(/[^a-z0-9_]+/i));
  const index = ids.findIndex((id) => id && words.has(id));
  if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
  return [{ path: "$", message }];
}


async function saveWhatsAppDraftJson(shop: string, bundle: unknown, etag: string | null, importedFrom?: string) {
  const store = new WhatsAppConversationRecordRepository(shop);
  try {
    validateWhatsAppChatbotWorkflowPackage(JSON.parse(JSON.stringify(bundle)));
  } catch (error) {
    const message = errorMessage(error);
    throw new AgentPackageInputError(`The WhatsApp package is not valid: ${message}`, localizeWhatsAppErrors(bundle, message));
  }
  const current = etag ?? (await store.findRecordById<WhatsAppWorkflowDraft>("draft"))?.etag ?? "";
  return saveWhatsAppWorkflowDraft(store, bundle, current, importedFrom ? { importedFrom } : {});
}

export const whatsAppAgentPackageKind: WhatsAppAgentPackageKindProvider = {
  kind: "whatsapp",
  detect: (bundle) => isAgentPackageObject(bundle) && isAgentPackageObject(bundle.graph) && "messages" in bundle,
  async loadState(shop) {
    const store = new WhatsAppConversationRecordRepository(shop);
    const [draft, pointer] = await Promise.all([
      store.findRecordById<WhatsAppWorkflowDraft>("draft"),
      store.findRecordById<{ id: string }>("published"),
    ]);
    const published = pointer
      ? await store.findRecordById<PublishedWhatsAppWorkflowRevision>(`revision:${pointer.id}`)
      : null;
    return {
      etag: draft?.etag ?? "",
      hasDraft: !!draft,
      text: draft ? JSON.stringify(draft.bundle, null, 2) : published ? JSON.stringify(published.bundle, null, 2) : "",
      publishedRevision: published
        ? { id: published.id, packageRevision: published.bundle.meta?.package_revision ?? null, publishedAt: published.publishedAt }
        : null,
    };
  },
  async download(shop, name) {
    if (name !== "whatsapp-draft") return null;
    const draft = await new WhatsAppConversationRecordRepository(shop).findRecordById<WhatsAppWorkflowDraft>("draft");
    if (!draft)
      return new Response("There is no WhatsApp draft yet.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
      });
    return { filename: "whatsapp-draft", body: draft.bundle };
  },
  async importAsDraft(shop, bundle, { source }) {
    await saveWhatsAppDraftJson(shop, bundle, null, source);
    return { draft: "the WhatsApp draft", review: "Review and publish it on the WhatsApp page." };
  },
  async saveRawDraft(shop, text, form) {
    if (text.length > AGENT_PACKAGE_SIZE_LIMITS.whatsapp) throw new Error("WhatsApp packages must be under 2 MB.");
    await saveWhatsAppDraftJson(shop, parseJsonWithPosition(text), str(form, "etag"));
    return "Saved the WhatsApp draft.";
  },
};
