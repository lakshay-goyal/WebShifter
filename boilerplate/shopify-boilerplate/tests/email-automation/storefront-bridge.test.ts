import { expect, test } from "bun:test";
import { recordAuthenticatedEmailEvent } from "../../apps/storefront/app/lib/email-automation";
test("bridge ignores anonymous IDs and retries with an identical signed event", async () => {
  const original = globalThis.fetch; const bodies: string[] = [];
  globalThis.fetch = (async (_url, init) => { bodies.push(String(init?.body)); return new Response(null, { status: bodies.length === 1 ? 503 : 200 }); }) as typeof fetch;
  const env = { EMAIL_AUTOMATION_APP_URL: "https://app.example.test", EMAIL_AUTOMATION_SHOP: "test.myshopify.com", EMAIL_AUTOMATION_BRIDGE_SECRET: "test-only" };
  try {
    await recordAuthenticatedEmailEvent(env, ""); expect(bodies).toHaveLength(0);
    await recordAuthenticatedEmailEvent(env, "gid://shopify/Customer/1"); expect(bodies).toHaveLength(2); expect(bodies[0]).toBe(bodies[1]);
  } finally { globalThis.fetch = original; }
});
