/** Verify tenant-scoped Meta challenge/signature requests before queueing webhook events. */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  WhatsAppConversationRecordRepository,
  runWithExclusiveWhatsAppWorkerLock,
  type WhatsAppConversationRecordStorage,
} from "./whatsapp-conversation-record-repository.server";
import {
  decryptWhatsAppCloudApiCredentials,
  compareWhatsAppSecretsInConstantTime,
  verifyMetaWhatsAppWebhookSignature,
  type WhatsAppBusinessAccountConnection,
} from "./whatsapp-cloud-api-client.server";
import {
  processPendingWhatsAppMessages,
  recordIncomingWhatsAppWebhookEvents,
} from "./whatsapp-conversation-and-message-orchestration.server";
function requireValidWhatsAppWebhookShop(shop: string | undefined) {
  if (!shop || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    throw new Response("Not found", { status: 404 });
  return shop;
}
export type WhatsAppInlineProcessingMode = "background" | "await" | "off";
/**
 * Reply inline: once events are durably stored, process them straight away instead of waiting
 * for the scheduled worker. "background" acknowledges Meta first; the worker stays the fallback
 * (a busy lock or crash simply leaves the inbound pending for the next run).
 */
export function createVerifiedWhatsAppWebhookRouteHandlers(
  createStore: (shop: string) => WhatsAppConversationRecordStorage = (shop) =>
    new WhatsAppConversationRecordRepository(shop),
  {
    inline = "background",
    processInline = (store: WhatsAppConversationRecordStorage, shop: string) =>
      processPendingWhatsAppMessages(store, shop, undefined, { sweep: false }),
  }: {
    inline?: WhatsAppInlineProcessingMode;
    processInline?: (
      store: WhatsAppConversationRecordStorage,
      shop: string,
    ) => Promise<unknown>;
  } = {},
) {
  const runInline = async (
    store: WhatsAppConversationRecordStorage,
    shop: string,
  ) => {
    try {
      await processInline(store, shop);
    } catch {
      // Busy lock or provider failure: the scheduled worker retries pending inbound events.
    }
  };
  return {
    async loader({ request, params }: LoaderFunctionArgs) {
      const shop = requireValidWhatsAppWebhookShop(params.shop),
        store = createStore(shop),
        connection =
          await store.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
      if (!connection) return new Response("Not configured", { status: 404 });
      const url = new URL(request.url),
        credentials = decryptWhatsAppCloudApiCredentials(
          connection.credentials,
          shop,
        );
      if (
        url.searchParams.get("hub.mode") !== "subscribe" ||
        !compareWhatsAppSecretsInConstantTime(
          url.searchParams.get("hub.verify_token") ?? "",
          credentials.verifyToken,
        )
      )
        return new Response("Forbidden", { status: 403 });
      await runWithExclusiveWhatsAppWorkerLock(store, async () => {
        const current =
          await store.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
        if (current?.generation !== connection.generation)
          throw new Error("Connection changed");
        current.webhookVerifiedAt = Date.now();
        await store.saveRecord("connection", "connection", "", current);
      });
      return new Response(url.searchParams.get("hub.challenge") ?? "", {
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      });
    },
    async action({ request, params }: ActionFunctionArgs) {
      if (request.method !== "POST") return new Response(null, { status: 405 });
      const shop = requireValidWhatsAppWebhookShop(params.shop),
        store = createStore(shop),
        connection =
          await store.findRecordById<WhatsAppBusinessAccountConnection>(
            "connection",
          );
      if (!connection) return new Response(null, { status: 404 });
      if (Number(request.headers.get("content-length") ?? 0) > 1_000_000)
        return new Response(null, { status: 413 });
      const raw = await request.text();
      if (Buffer.byteLength(raw) > 1_000_000)
        return new Response(null, { status: 413 });
      const credentials = decryptWhatsAppCloudApiCredentials(
        connection.credentials,
        shop,
      );
      if (
        !verifyMetaWhatsAppWebhookSignature(
          raw,
          request.headers.get("x-hub-signature-256") ?? "",
          credentials.appSecret,
        )
      )
        return new Response(null, { status: 403 });
      try {
        const stored = await recordIncomingWhatsAppWebhookEvents(
          store,
          JSON.parse(raw),
          credentials,
        );
        if (stored && connection.active && inline !== "off") {
          if (inline === "await") await runInline(store, shop);
          else void runInline(store, shop);
        }
        return new Response("EVENT_RECEIVED");
      } catch (error) {
        if (
          error instanceof SyntaxError ||
          /mismatch|Invalid|too large/.test((error as Error).message)
        )
          return new Response(null, { status: 400 });
        throw error;
      }
    },
  };
}
