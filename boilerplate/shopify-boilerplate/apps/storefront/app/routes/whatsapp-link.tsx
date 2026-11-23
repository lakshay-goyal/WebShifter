import { Form, useActionData } from "react-router";
import { customerAccountContext } from "~/lib/customer-account";
import { verifiedEmailBuyer } from "~/lib/email-automation";
import { envContext } from "~/lib/env";
import type { Route } from "./+types/whatsapp-link";
export async function action({ request, context }: Route.ActionArgs) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    throw new Response("Forbidden", { status: 403 });
  const customerId = await verifiedEmailBuyer(
    context.get(customerAccountContext),
  );
  if (!customerId) throw new Response("Sign in first", { status: 401 });
  const env = context.get(envContext);
  if (
    !env.EMAIL_AUTOMATION_APP_URL ||
    !env.EMAIL_AUTOMATION_SHOP ||
    !env.EMAIL_AUTOMATION_BRIDGE_SECRET
  )
    return { error: "WhatsApp account linking is not configured." };
  const endpoint = new URL("/api/marketing-link", env.EMAIL_AUTOMATION_APP_URL);
  if (endpoint.protocol !== "https:") throw Error("Use HTTPS");
  const body = JSON.stringify({
    shop: env.EMAIL_AUTOMATION_SHOP,
    customerId,
    timestamp: Date.now(),
  });
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.EMAIL_AUTOMATION_BRIDGE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-agency-email-signature": signature,
    },
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok)
    return {
      error:
        response.status === 429
          ? "Wait one minute before generating another code."
          : "Linking is temporarily unavailable.",
    };
  const result = (await response.json()) as { code: string; expiresAt: number };
  return { code: result.code };
}
export default function WhatsAppLink() {
  const result = useActionData<typeof action>();
  return (
    <main
      id="main-content"
      style={{ maxWidth: 640, margin: "60px auto", padding: 24 }}
    >
      <h1>Link your WhatsApp support history</h1>
      <p>
        Sign in, generate a code and send it to this store’s WhatsApp support
        chatbot. This connects your support history to your customer account. It
        does not subscribe you to marketing.
      </p>
      <Form method="post">
        <button>Generate a ten-minute link code</button>
      </Form>
      {result && "code" in result ? (
        <p role="status">
          Send <strong>LINK {result.code}</strong> to the store’s WhatsApp
          support number. Keep this code private.
        </p>
      ) : null}
      {result && "error" in result ? <p role="alert">{result.error}</p> : null}
      <a href="/account">Back to account</a>
    </main>
  );
}
