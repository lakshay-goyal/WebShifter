import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { requireMarketingAccess, sameOrigin } from "../lib/marketing.server";
import { requireSettingsOwner } from "../lib/settings.server";
import { WhatsAppStore } from "../lib/whatsapp/store.server";
import type { Chat, ChatMessage } from "../lib/whatsapp/service.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  const id = new URL(request.url).searchParams.get("conversation") ?? "";
  if (!/^conversation:[a-f0-9]{64}$/.test(id))
    throw new Response("Invalid conversation", { status: 400 });
  const store = new WhatsAppStore(session.shop),
    conversation = await store.get<Chat>(id);
  if (!conversation) throw new Response("Not found", { status: 404 });
  const result: {
    conversation: Chat;
    messages: unknown[];
    queries: unknown[];
    statuses: unknown[];
    interactions: unknown[];
    transitions: unknown[];
  } = { conversation, messages: [], queries: [], statuses: [], interactions: [], transitions: [] };
  for (const [kind, key] of [
    ["message", "messages"],
    ["query", "queries"],
    ["status", "statuses"],
    ["interaction", "interactions"],
    ["transition", "transitions"],
  ] as const) {
    let offset = 0;
    for (;;) {
      const rows = await store.list<ChatMessage>(kind, id, 1000, offset);
      result[key].push(
        ...rows.map((row) => {
          const value = { ...row.value };
          delete value.payload;
          return value;
        }),
      );
      if (rows.length < 1000) break;
      offset += rows.length;
    }
  }
  return Response.json(result, {
    headers: {
      "Content-Disposition":
        'attachment; filename="whatsapp-conversation.json"',
      "Cache-Control": "no-store",
    },
  });
}
