import type { ActionFunctionArgs } from "react-router";
import { WhatsAppStore } from "../lib/whatsapp/store.server";
import { work, prune } from "../lib/whatsapp/service.server";
import { secureEqual } from "../lib/whatsapp/provider.server";
export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.WHATSAPP_WORKER_SECRET ?? "";
  if (
    request.method !== "POST" ||
    secret.length < 24 ||
    !secureEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
  )
    return new Response(null, { status: 401 });
  // Explicit configured installation; browser input never chooses a worker's tenant.
  const shop = process.env.WHATSAPP_SHOP ?? "";
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    return Response.json(
      { error: "Configure WHATSAPP_SHOP for this client deployment" },
      { status: 503 },
    );
  try {
    const store = new WhatsAppStore(shop),
      result = await work(store, shop);
    await prune(store);
    return Response.json(result);
  } catch {
    return Response.json(
      { error: "Worker held or unavailable; inspect the owner dashboard" },
      { status: 503 },
    );
  }
}
