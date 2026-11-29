/**
 * Engine email routes work without the one-time Email Marketing plugin (a premium client): the signed event route
 * still verifies, runs the premium hook and answers {queued: 0}; commerce webhooks answer 200 without native work.
 * With the one-time integration registered, webhooks reach native handling once per webhook id.
 */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { createHmac } from "node:crypto";
// Shared harness: temp SQLite with every migration and the full-shape shopify.server mock; its
// authenticate.webhook resolves to `webhook.context`.
import { cleanTables, db, removeTestDatabase, webhook } from "../agency-setup/agency-test-environment";

const shop = "engine.myshopify.com";
const bridgeSecret = "engine-bridge-secret-fake-000000000001";

const hooks = await import("../../apps/admin/app/lib/optional-plugin-hooks.server");
const { handleInstalledNativeEmailCommerceWebhook } = await import(
  "../../apps/admin/app/features/email-engine/native-email-plugin-hooks.server"
);
const { action: eventAction } = await import("../../apps/admin/app/routes/api.email-automation.event");
const webhookRoutes = {
  "orders/create": await import("../../apps/admin/app/routes/webhooks.orders.create"),
  "customers/create": await import("../../apps/admin/app/routes/webhooks.customers.create"),
  "customers/update": await import("../../apps/admin/app/routes/webhooks.customers.update"),
  "fulfillments/create": await import("../../apps/admin/app/routes/webhooks.fulfillments.create"),
  "inventory_levels/update": await import("../../apps/admin/app/routes/webhooks.inventory_levels.update"),
};

const captured: unknown[][] = [];
const cleanups: (() => void)[] = [];
const signedEvent = (payload: unknown) => {
  const body = JSON.stringify(payload);
  return new Request("https://app.example.com/api/email-automation/event", {
    method: "POST",
    headers: { "x-agency-email-signature": createHmac("sha256", bridgeSecret).update(body).digest("hex") },
    body,
  });
};
const loginEvent = () => ({
  shop,
  customerId: "gid://shopify/Customer/7",
  event: "customer.login",
  subject: "customer:7",
  timestamp: Date.now(),
});
const webhookRequest = (topic: string, webhookId = `wh-${topic}`, payload: unknown = {}) => {
  webhook.context = { shop, topic, webhookId, payload, admin: undefined };
  return new Request(`https://app.example.com/webhooks/${topic}`, { method: "POST" });
};

beforeEach(async () => {
  await cleanTables(["EmailAutomationWebhookReceipt"]);
  process.env.EMAIL_AUTOMATION_BRIDGE_SECRET = bridgeSecret;
  process.env.EMAIL_AUTOMATION_SHOP = shop;
  captured.length = 0;
});
afterAll(async () => {
  for (const cleanup of cleanups) cleanup();
  delete process.env.EMAIL_AUTOMATION_BRIDGE_SECRET;
  delete process.env.EMAIL_AUTOMATION_SHOP;
  removeTestDatabase();
});

describe("without the one-time email plugin", () => {
  test("no native email hook is registered", async () => {
    expect(await hooks.listOptionalPluginHooks("enrollNativeEmailAutomationEvent")).toEqual([]);
    expect(await hooks.listOptionalPluginHooks("handleNativeEmailCommerceWebhook")).toEqual([]);
  });

  test("a verified storefront event runs the premium hook and queues nothing", async () => {
    cleanups.push(
      hooks.registerOptionalPluginLifecycleHooks({
        capturePremiumVerifiedAutomationEvent: async (...args) => {
          captured.push(args);
        },
      }),
    );
    const event = loginEvent();
    const response = await eventAction({ request: signedEvent(event) } as never);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ queued: 0 });
    expect(captured).toEqual([[shop, event]]);
  });

  test("an unverified or malformed event is still refused before any hook", async () => {
    const bad = await eventAction({ request: signedEvent({ ...loginEvent(), subject: "customer:8" }) } as never);
    expect(bad.status).toBe(400);
    const unsigned = await eventAction({
      request: new Request("https://app.example.com/api/email-automation/event", {
        method: "POST",
        headers: { "x-agency-email-signature": "0".repeat(64) },
        body: JSON.stringify(loginEvent()),
      }),
    } as never);
    expect(unsigned.status).toBe(401);
    expect(captured).toEqual([]);
  });

  test("commerce webhook routes answer 200 without native processing", async () => {
    const payloads: Record<string, unknown> = {
      "orders/create": { id: 1, admin_graphql_api_id: "gid://shopify/Order/1", customer: { id: 7 } },
      "customers/create": { id: 7, email_marketing_consent: { state: "subscribed" } },
      "customers/update": { id: 7, email_marketing_consent: { state: "unsubscribed" } },
      "fulfillments/create": { id: 3, order_id: 1 },
      "inventory_levels/update": { inventory_item_id: 9, location_id: 1, available: 4 },
    };
    for (const [topic, route] of Object.entries(webhookRoutes)) {
      const response = await route.action({ request: webhookRequest(topic, `wh-${topic}`, payloads[topic]) } as never);
      expect(response.status).toBe(200);
    }
    expect(await db.emailAutomationWebhookReceipt.count()).toBe(0);
  });
});

describe("with a native email hook", () => {
  test("a webhook route hands the context to the hook and a hook failure propagates for a Shopify retry", async () => {
    const seen: unknown[] = [];
    let failNext = true;
    const unregister = hooks.registerOptionalPluginLifecycleHooks({
      handleNativeEmailCommerceWebhook: async (context) => {
        seen.push(context);
        if (failNext) {
          failNext = false;
          throw new Error("native failure");
        }
      },
    });
    try {
      const route = webhookRoutes["customers/create"];
      const request = () => webhookRequest("CUSTOMERS_CREATE", "wh-retry", { id: 7 });
      await expect(route.action({ request: request() } as never)).rejects.toThrow("native failure");
      expect((await route.action({ request: request() } as never)).status).toBe(200);
      expect(seen).toHaveLength(2);
      expect(seen[0]).toEqual({ shop, topic: "CUSTOMERS_CREATE", webhookId: "wh-retry", payload: { id: 7 }, admin: undefined });
    } finally {
      unregister();
    }
  });

  // The one-time plugin is absent from premium clients.
  const nativeIntegration = new URL(
    "../../apps/admin/app/features/email-marketing/one-time-plugin-integration.server.ts",
    import.meta.url,
  );
  test.skipIf(!existsSync(nativeIntegration))("the one-time integration processes each webhook id once and answers storefront events", async () => {
    const unregister = hooks.registerOptionalPluginLifecycleHooks(await import(nativeIntegration.href));
    try {
      const context = {
        shop,
        topic: "CUSTOMERS_CREATE",
        webhookId: "wh-once",
        payload: { id: 7, email_marketing_consent: { state: "subscribed" } },
      };
      await handleInstalledNativeEmailCommerceWebhook(context);
      await handleInstalledNativeEmailCommerceWebhook(context);
      expect(await db.emailAutomationWebhookReceipt.count({ where: { shop, webhookId: "wh-once" } })).toBe(1);
      await handleInstalledNativeEmailCommerceWebhook({ ...context, topic: "products/update", webhookId: "wh-other" });
      expect(await db.emailAutomationWebhookReceipt.count({ where: { webhookId: "wh-other" } })).toBe(0);
      // No installed package: the native path is reached and enrolls nothing.
      const response = await eventAction({ request: signedEvent(loginEvent()) } as never);
      expect(await response.json()).toEqual({ queued: 0 });
    } finally {
      unregister();
    }
  });
});
