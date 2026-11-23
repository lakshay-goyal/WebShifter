import { expect, test, mock } from "bun:test";
let owner = true;
let online = true;
mock.module("../../apps/admin/app/shopify.server", () => ({
  authenticate: {
    admin: async () => ({
      session: {
        shop: "fixture.myshopify.com",
        isOnline: online,
        onlineAccessInfo: {
          associated_user: { account_owner: owner, id: 123 },
        },
      },
      admin: { graphql: async () => Response.json({}) },
    }),
  },
  unauthenticated: { admin: async () => ({}) },
}));
mock.module(
  "../../apps/admin/app/features/pinterest-agent/pinterest-workspace-repository.server",
  () => ({
    PinterestWorkspaceRepository: class {
      settings() {
        return Promise.resolve({ enabled: false, automaticReviews: false });
      }
      cached() {
        return Promise.resolve(null);
      }
      evidence() {
        return Promise.resolve({});
      }
      records = { findRecordById: async () => [] };
    },
  }),
);
mock.module(
  "../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server",
  () => ({
    MarketingHistoryRecordRepository: class {
      findRecordById() {
        return Promise.resolve(null);
      }
    },
  }),
);
const { createPinterestDashboardHandlers } = await import(
  "../../apps/admin/app/features/pinterest-agent/pinterest-dashboard-request-handlers.server"
);
const handlers = createPinterestDashboardHandlers("launch");
async function denied(request: Request) {
  try {
    await handlers.action({ request, params: {}, context: {} } as any);
    throw Error("Expected denial");
  } catch (error) {
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).status).toBe(403);
  }
}
test("non-owner and cross-origin mutations never reach the Pinterest API", async () => {
  owner = false;
  await denied(
    new Request("https://shop.example/app/pinterest-agent", {
      method: "POST",
      headers: { Origin: "https://shop.example" },
      body: "operation=prepare",
    }),
  );
  owner = true;
  await denied(
    new Request("https://shop.example/app/pinterest-agent", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
      body: "operation=prepare",
    }),
  );
});
test("offline sessions cannot access the marketing dashboard", async () => {
  online = false;
  try {
    await handlers.loader({
      request: new Request("https://shop.example/app/pinterest-agent"),
      params: {},
      context: {},
    } as any);
    throw Error("Expected denial");
  } catch (error) {
    expect((error as Response).status).toBe(403);
  }
  online = true;
});
