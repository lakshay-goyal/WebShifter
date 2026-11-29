import { shopifyServerMock } from "../support/shopify-server-mock";
import { afterAll, expect, test, mock } from "bun:test";
let owner = true;
let online = true;
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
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
// Bun shares mocked modules with every later test file, so the fakes extend the real classes and only
// short-circuit while this file runs; afterwards they behave exactly like the real repositories.
const realPinterestRepositoryModule = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-workspace-repository.server"
);
const realMarketingRepositoryModule = await import(
  "../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server"
);
const { PinterestWorkspaceRepository: RealPinterestWorkspaceRepository } =
  realPinterestRepositoryModule;
const { MarketingHistoryRecordRepository: RealMarketingHistoryRecordRepository } =
  realMarketingRepositoryModule;
let fakeRepositories = true;
afterAll(() => {
  fakeRepositories = false;
});
class FakePinterestWorkspaceRepository extends RealPinterestWorkspaceRepository {
  constructor(shop: string) {
    super(shop);
    const records = this.records;
    (this as { records: unknown }).records = new Proxy(records, {
      get(target, property, receiver) {
        if (fakeRepositories && property === "findRecordById") return async () => [];
        return Reflect.get(target, property, receiver);
      },
    });
  }
  override settings(...args: Parameters<InstanceType<typeof RealPinterestWorkspaceRepository>["settings"]>) {
    if (!fakeRepositories) return super.settings(...args);
    return Promise.resolve({ enabled: false, automaticReviews: false });
  }
  override cached(...args: Parameters<InstanceType<typeof RealPinterestWorkspaceRepository>["cached"]>) {
    if (!fakeRepositories) return super.cached(...args);
    return Promise.resolve(null) as ReturnType<InstanceType<typeof RealPinterestWorkspaceRepository>["cached"]>;
  }
  override evidence() {
    if (!fakeRepositories) return super.evidence();
    return Promise.resolve({});
  }
}
class FakeMarketingHistoryRecordRepository extends RealMarketingHistoryRecordRepository {
  override findRecordById<T>(id: string): Promise<T | null> {
    if (!fakeRepositories) return super.findRecordById<T>(id);
    return Promise.resolve(null);
  }
}
mock.module(
  "../../apps/admin/app/features/pinterest-engine/pinterest-workspace-repository.server",
  () => ({
    ...realPinterestRepositoryModule,
    PinterestWorkspaceRepository: FakePinterestWorkspaceRepository,
  }),
);
mock.module(
  "../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server",
  () => ({
    ...realMarketingRepositoryModule,
    MarketingHistoryRecordRepository: FakeMarketingHistoryRecordRepository,
  }),
);
const { createPinterestDashboardHandlers } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-dashboard-request-handlers.server"
);
const handlers = createPinterestDashboardHandlers("launch", [
  { id: "prepare", label: "Prepare launch and handoff", fields: [] },
]);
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
