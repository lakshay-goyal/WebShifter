/** Validate current Meta-approved text templates, record explicit consent and prepare reviewed campaigns. */
import { randomUUID } from "node:crypto";
import {
  requestWhatsAppGraphApi,
  decryptWhatsAppCloudApiCredentials,
  type WhatsAppBusinessAccountConnection,
} from "./whatsapp-cloud-api-client.server";
import {
  runWithExclusiveWhatsAppWorkerLock,
  type WhatsAppConversationRecordStorage,
} from "./whatsapp-conversation-record-repository.server";
import type { WhatsAppSupportConversation } from "./whatsapp-conversation-and-message-orchestration.server";
export function compileApprovedWhatsAppTextTemplate(
  template: any,
  body: unknown,
  header: unknown = "",
) {
  if (
    template?.status !== "APPROVED" ||
    !["MARKETING", "UTILITY"].includes(template.category) ||
    !Array.isArray(body) ||
    body.length > 30 ||
    body.some((x: any) => typeof x !== "string" || x.length > 1024) ||
    typeof header !== "string" ||
    header.length > 60
  )
    throw Error(
      "Use an approved marketing/utility template with bounded text parameters",
    );
  const components: any[] = [],
    copy: string[] = [];
  for (const c of template.components || []) {
    if (c.type === "BUTTONS") {
      if (c.buttons?.some((b: any) => String(b.url || "").includes("{{")))
        throw Error("Dynamic URL buttons require a separate reviewed adapter");
      continue;
    }
    if (c.type === "HEADER" && c.format !== "TEXT")
      throw Error("This composer supports text headers and bodies");
    if (!["HEADER", "BODY", "FOOTER"].includes(c.type))
      throw Error("Unsupported template component");
    const parameters =
      c.type === "BODY" ? body : c.type === "HEADER" && header ? [header] : [];
    const indexes = [...String(c.text || "").matchAll(/{{\s*(\d+)\s*}}/g)].map(
      (m) => Number(m[1]),
    );
    const needed = indexes.length ? Math.max(...indexes) : 0;
    if (needed !== parameters.length)
      throw Error(`Expected ${needed} ${c.type.toLowerCase()} parameters`);
    if (needed)
      components.push({
        type: c.type.toLowerCase(),
        parameters: parameters.map((text: string) => ({ type: "text", text })),
      });
    copy.push(
      String(c.text || "").replace(
        /{{\s*(\d+)\s*}}/g,
        (_: string, n: string) => parameters[Number(n) - 1] || "",
      ),
    );
  }
  return {
    template: {
      name: template.name,
      language: { code: template.language },
      ...(components.length ? { components } : {}),
    },
    body: copy.join("\n\n"),
    templateId: String(template.id),
  };
}
export async function recordWhatsAppMarketingConsent(
  store: WhatsAppConversationRecordStorage,
  id: string,
  optedIn: boolean,
  evidence: string,
  actor: string,
) {
  if (
    !/^conversation:[a-f0-9]{64}$/.test(id) ||
    evidence.trim().length < 3 ||
    evidence.length > 1000
  )
    throw Error(
      "Choose a conversation and record the customer's WhatsApp marketing consent evidence",
    );
  return runWithExclusiveWhatsAppWorkerLock(store, async () => {
    const chat = await store.findRecordById<WhatsAppSupportConversation>(id);
    if (!chat) throw Error("Conversation not found");
    if (optedIn && chat.status === "suppressed")
      throw Error("STOP cannot be overridden by an admin consent checkbox");
    await store.saveRecord(`consent:${id}`, "consent", id, {
      optedIn,
      evidence,
      actor,
      account: chat.account,
      at: Date.now(),
    });
  });
}
export async function createApprovedWhatsAppCampaignReview(
  store: WhatsAppConversationRecordStorage,
  input: {
    name: string;
    language: string;
    body: unknown;
    header: string;
    recipients: string[];
  },
  actor: string,
  lookup = requestWhatsAppGraphApi,
) {
  if (
    !/^[a-z0-9_]{1,512}$/.test(input.name) ||
    !/^\w{2,12}$/.test(input.language) ||
    !Array.isArray(input.recipients) ||
    input.recipients.length < 1 ||
    input.recipients.length > 100
  )
    throw Error("Choose a template, language and 1–100 existing conversations");
  const connection =
    await store.findRecordById<WhatsAppBusinessAccountConnection>("connection");
  if (!connection?.active)
    throw Error("Activate the verified WhatsApp connection first");
  const credentials = decryptWhatsAppCloudApiCredentials(
    connection.credentials,
    (store as any).shop,
  );
  const response = await lookup(
    credentials,
    `${credentials.wabaId}/message_templates`,
    "GET",
    {
      name: input.name,
      fields: "id,name,language,status,category,components",
      limit: "100",
    },
  );
  const template = response.data?.find(
    (t) => t.name === input.name && t.language === input.language,
  );
  const compiled = compileApprovedWhatsAppTextTemplate(
    template,
    input.body,
    input.header,
  );
  return runWithExclusiveWhatsAppWorkerLock(store, () =>
    store.runInDatabaseTransaction(async (tx) => {
      const current =
        await tx.findRecordById<WhatsAppBusinessAccountConnection>(
          "connection",
        );
      if (current?.generation !== connection.generation || !current.active)
        throw Error("Connection changed");
      for (const id of new Set(input.recipients)) {
        const c = await tx.findRecordById<WhatsAppSupportConversation>(id),
          consent = await tx.findRecordById<any>(`consent:${id}`);
        if (
          !id.startsWith("conversation:") ||
          !c ||
          c.account !== current.accountKey ||
          c.status === "suppressed" ||
          !consent?.optedIn ||
          consent.account !== c.account
        )
          throw Error(
            "Every recipient needs current recorded WhatsApp marketing consent",
          );
      }
      const review = {
        id: randomUUID(),
        ...compiled,
        recipients: [...new Set(input.recipients)],
        generation: current.generation,
        actor,
        at: Date.now(),
      };
      await tx.saveRecord(
        `campaign-review:${review.id}`,
        "campaign-review",
        "",
        review,
      );
      return review;
    }),
  );
}
