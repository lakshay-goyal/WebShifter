/** Trusted server adapters emit verified behavioral events, never browser identities. */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { ActionFunctionArgs } from "react-router";
import { PremiumApplicationFactory } from "../features/email-agent-premium/premium-application-factory.server";
import { PremiumInteractionCapture } from "../features/email-agent-premium/premium-snapshot-feed.server";
export async function action({ request }: ActionFunctionArgs) {
  try {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const shop = new URL(request.url).searchParams.get("shop") || "",
      app = new PremiumApplicationFactory().create(shop);
    if (
      !(await app.workspace.settings()).enabled ||
      !app.connection.eventSecret
    )
      return new Response(null, { status: 404 });
    const body = await request.text();
    if (Buffer.byteLength(body) > 16384)
      return new Response(null, { status: 413 });
    const signature = request.headers.get("x-agency-premium-signature") || "";
    if (
      !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(
        Buffer.from(signature, "hex"),
        createHmac("sha256", app.connection.eventSecret).update(body).digest(),
      )
    )
      return new Response(null, { status: 401 });
    await new PremiumInteractionCapture(app.store).recordVerifiedCustomEvent(
      JSON.parse(body),
    );
    return Response.json(
      { status: "recorded" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response("Premium interaction rejected", { status: 400 });
  }
}
