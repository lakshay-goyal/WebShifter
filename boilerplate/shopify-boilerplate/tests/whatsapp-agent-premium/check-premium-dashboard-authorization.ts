import { shopifyServerMock } from "../support/shopify-server-mock";
/** Run in a separate Bun process: framework authentication is mocked, requests and permission helpers are real. */
import { mock } from "bun:test";
import assert from "node:assert/strict";
let isOnline = true,
  owner = true;
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: {
    admin: async () => ({
      session: {
        shop: "other.myshopify.com",
        isOnline,
        onlineAccessInfo: { associated_user: { account_owner: owner } },
      },
    }),
  },
}));
const { loader, action } =
  await import("../../apps/admin/app/features/whatsapp-agent-premium/premium-dashboard-request-handlers.server");
async function rejected(callback: () => Promise<unknown>, status: number) {
  try {
    await callback();
    assert.fail("Unauthorized request accepted");
  } catch (error) {
    assert.ok(error instanceof Response);
    assert.equal(error.status, status);
  }
}
isOnline = false;
await rejected(
  () =>
    loader({
      request: new Request("https://app.example/app/whatsapp-premium"),
    } as any),
  403,
);
isOnline = true;
owner = false;
await rejected(
  () =>
    action({
      request: new Request("https://app.example/app/whatsapp-premium", {
        method: "POST",
        headers: { Origin: "https://app.example" },
        body: "operation=pause",
      }),
    } as any),
  403,
);
owner = true;
await rejected(
  () =>
    action({
      request: new Request("https://app.example/app/whatsapp-premium", {
        method: "POST",
        headers: { Origin: "https://attacker.example" },
        body: "operation=pause",
      }),
    } as any),
  403,
);
await rejected(
  () =>
    action({
      request: new Request("https://app.example/app/whatsapp-premium", {
        method: "POST",
        headers: { Origin: "https://app.example", "Content-Length": "128001" },
        body: "operation=pause",
      }),
    } as any),
  413,
);
console.log(
  "Premium dashboard rejects offline sessions, ungranted staff, cross-origin changes and oversized requests",
);
