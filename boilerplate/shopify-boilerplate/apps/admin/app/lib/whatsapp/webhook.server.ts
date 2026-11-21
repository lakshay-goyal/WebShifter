import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { WhatsAppStore, locked, type Store } from "./store.server";
import {
  decrypt,
  secureEqual,
  validSignature,
  type Connection,
} from "./provider.server";
import { ingest } from "./service.server";
function tenant(shop: string | undefined) {
  if (!shop || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    throw new Response("Not found", { status: 404 });
  return shop;
}
export function createWhatsAppHandlers(
  createStore: (shop: string) => Store = (shop) => new WhatsAppStore(shop),
) {
  return {
    async loader({ request, params }: LoaderFunctionArgs) {
      const shop = tenant(params.shop),
        store = createStore(shop),
        connection = await store.get<Connection>("connection");
      if (!connection) return new Response("Not configured", { status: 404 });
      const url = new URL(request.url),
        credentials = decrypt(connection.credentials, shop);
      if (
        url.searchParams.get("hub.mode") !== "subscribe" ||
        !secureEqual(
          url.searchParams.get("hub.verify_token") ?? "",
          credentials.verifyToken,
        )
      )
        return new Response("Forbidden", { status: 403 });
      await locked(store, async () => {
        const current = await store.get<Connection>("connection");
        if (current?.generation !== connection.generation)
          throw new Error("Connection changed");
        current.webhookVerifiedAt = Date.now();
        await store.put("connection", "connection", "", current);
      });
      return new Response(url.searchParams.get("hub.challenge") ?? "", {
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      });
    },
    async action({ request, params }: ActionFunctionArgs) {
      if (request.method !== "POST") return new Response(null, { status: 405 });
      const shop = tenant(params.shop),
        store = createStore(shop),
        connection = await store.get<Connection>("connection");
      if (!connection) return new Response(null, { status: 404 });
      if (Number(request.headers.get("content-length") ?? 0) > 1_000_000)
        return new Response(null, { status: 413 });
      const raw = await request.text();
      if (Buffer.byteLength(raw) > 1_000_000)
        return new Response(null, { status: 413 });
      const credentials = decrypt(connection.credentials, shop);
      if (
        !validSignature(
          raw,
          request.headers.get("x-hub-signature-256") ?? "",
          credentials.appSecret,
        )
      )
        return new Response(null, { status: 403 });
      try {
        await ingest(store, JSON.parse(raw), credentials);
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
