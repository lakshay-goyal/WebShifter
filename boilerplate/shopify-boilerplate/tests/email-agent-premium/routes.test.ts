import { shopifyServerMock } from "../support/shopify-server-mock";
import { afterAll, beforeEach, expect, mock, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const directory = mkdtempSync(join(tmpdir(), "premium-routes-"));
process.env.DATABASE_URL = `file:${join(directory, "db.sqlite")}`;
process.env.EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON = JSON.stringify({
  "one.myshopify.com": {
    tenant_id: "one",
    base_url: "https://premium.example.test",
    api_token_env: "PREMIUM_OPERATOR",
    read_token_env: "PREMIUM_READER",
    snapshot_token_env: "PREMIUM_SOURCE",
    worker_token_env: "PREMIUM_WORKER",
    ledger_complete: true,
    tracking_state: "enabled",
  },
});
Object.assign(process.env, {
  PREMIUM_OPERATOR: "do-not-expose-operator",
  PREMIUM_READER: "do-not-expose-reader",
  PREMIUM_SOURCE: "source-token",
  PREMIUM_WORKER: "worker-token",
});
let owner = true,
  shop = "one.myshopify.com",
  online = true;
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: {
    admin: async () => ({
      session: {
        shop,
        isOnline: online,
        onlineAccessInfo: {
          associated_user: { account_owner: owner, id: 123 },
        },
      },
    }),
  },
}));
const { default: db } = await import("../../apps/admin/app/db.server");
for (const name of [
  "20261121000000_email_automation",
  "20261121010000_email_automation_runtime",
  "20261122000000_email_editor",
  "20261122020000_marketing_analytics",
]) {
  for (const sql of readFileSync(
    new URL(
      `../../apps/admin/prisma/migrations/${name}/migration.sql`,
      import.meta.url,
    ),
    "utf8",
  )
    .split(";")
    .filter((value) => value.trim()))
    await db.$executeRawUnsafe(sql);
}
const { loader, action } =
  await import("../../apps/admin/app/features/email-agent-premium/premium-dashboard-request-handlers.server");
const { loader: feed } =
  await import("../../apps/admin/app/routes/api.email-agent-premium.snapshot");
const { action: worker } =
  await import("../../apps/admin/app/routes/api.email-agent-premium.worker");
const { MarketingHistoryRecordRepository } =
  await import("../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server");
const { PremiumWorkspaceRepository, DEFAULT_PREMIUM_SETTINGS } =
  await import("../../apps/admin/app/features/email-agent-premium/premium-workspace-repository.server");
const originalFetch = globalThis.fetch;
const calls: any[] = [];
globalThis.fetch = (async (url: any, init: any) => {
  calls.push({
    url: String(url),
    method: init?.method,
    payload: init?.body ? JSON.parse(init.body) : null,
  });
  if (String(url).endsWith("/dashboard"))
    return Response.json({
      operations: { drafts: 1, pending_approvals: 1, outbox: {} },
      reports: [],
      campaigns: [
        { id: "draft-1", status: "draft", subject: "Current subject" },
      ],
      experiments: [],
      latest_report: null,
    });
  if (String(url).endsWith("/settings"))
    return Response.json({ settings: { daily_cap: 1 }, revision: "rev1" });
  if (String(url).endsWith("/sync-state"))
    return Response.json({ suppressions: [], messages: [], events: [] });
  return Response.json({ status: "completed" });
}) as typeof fetch;
const argumentsFor = (request: Request) =>
  ({ request, params: {}, context: {} }) as any;
const post = (fields: Record<string, string>, origin = "https://app.test") =>
  argumentsFor(
    new Request("https://app.test/app/email-agent-premium", {
      method: "POST",
      headers: { origin },
      body: new URLSearchParams(fields),
    }),
  );
beforeEach(async () => {
  owner = true;
  online = true;
  shop = "one.myshopify.com";
  calls.length = 0;
  await db.$executeRaw`DELETE FROM MarketingRecord`;
});
afterAll(async () => {
  globalThis.fetch = originalFetch;
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});
test("disabled owner page makes no remote call and activation persists/readbacks", async () => {
  let response: any = await loader(
    argumentsFor(new Request("https://app.test/app/email-agent-premium")),
  );
  expect(response.data.settings.enabled).toBeFalse();
  expect(calls).toHaveLength(0);
  await action(
    post({
      intent: "activation",
      enabled: "yes",
      scheduleOwner: "python",
      daily: "yes",
      weekly: "yes",
      timezone: "Asia/Kolkata",
    }),
  );
  response = await loader(
    argumentsFor(new Request("https://app.test/app/email-agent-premium")),
  );
  expect(response.data.settings.enabled).toBeTrue();
  expect(response.data.settings.timezone).toBe("Asia/Kolkata");
  expect(response.data.remote.campaigns).toHaveLength(1);
  expect(JSON.stringify(response.data)).not.toContain("do-not-expose");
});
test("online marketing authorization and same-origin forms are enforced", async () => {
  online = false;
  await expect(
    loader(
      argumentsFor(new Request("https://app.test/app/email-agent-premium")),
    ),
  ).rejects.toBeInstanceOf(Response);
  online = true;
  owner = false;
  await expect(
    loader(
      argumentsFor(new Request("https://app.test/app/email-agent-premium")),
    ),
  ).rejects.toBeInstanceOf(Response);
  owner = true;
  await expect(
    action(post({ intent: "activation" }, "https://evil.test")),
  ).rejects.toBeInstanceOf(Response);
  expect(calls).toHaveLength(0);
});
test("delegated staff cannot change connection or remote policy settings", async () => {
  const store = new MarketingHistoryRecordRepository(shop);
  await store.saveRecord("grant:123", "grant", "123", { userId: "123" });
  await new PremiumWorkspaceRepository(store).saveSettings({
    ...DEFAULT_PREMIUM_SETTINGS,
    enabled: true,
  });
  owner = false;
  await expect(
    action(post({ intent: "activation", enabled: "yes" })),
  ).rejects.toBeInstanceOf(Response);
  await expect(
    action(
      post({
        intent: "policies",
        policies: '{"live_sending":true}',
        revision: "rev1",
      }),
    ),
  ).rejects.toBeInstanceOf(Response);
  expect(calls).toHaveLength(0);
});
test("named commands bind tenant and approval actor server-side", async () => {
  await new PremiumWorkspaceRepository(
    new MarketingHistoryRecordRepository(shop),
  ).saveSettings({ ...DEFAULT_PREMIUM_SETTINGS, enabled: true });
  await action(post({ intent: "approve", draftId: "draft-1", actor: "evil" }));
  expect(calls[0].url).toBe(
    "https://premium.example.test/v1/tenants/one/campaigns/draft-1/approve",
  );
  expect(calls[0].payload).toEqual({ actor: "shopify:123" });
  const result: any = await action(
    post({ intent: "raw-proxy", url: "https://evil.test" }),
  );
  expect(result.init.status).toBe(400);
  expect(calls).toHaveLength(1);
});
test("source and background endpoints require independent tenant-bound bearer credentials", async () => {
  await new PremiumWorkspaceRepository(
    new MarketingHistoryRecordRepository(shop),
  ).saveSettings({ ...DEFAULT_PREMIUM_SETTINGS, enabled: true });
  const request = (token: string) =>
    argumentsFor(
      new Request(
        "https://app.test/api/email-agent-premium/snapshot?shop=one.myshopify.com",
        { headers: { authorization: token } },
      ),
    );
  expect((await feed(request("source-token"))).status).toBe(401);
  expect((await feed(request("Bearer worker-token"))).status).toBe(401);
  const response = await feed(request("Bearer source-token"));
  expect(response.status).toBe(200);
  const snapshot = await response.json();
  expect(snapshot.tenant_id).toBe("one");
  expect(snapshot.coverage.customers).toBeFalse();
  const bad = await worker(
    argumentsFor(
      new Request(
        "https://app.test/api/email-agent-premium/worker?shop=one.myshopify.com",
        { method: "POST", headers: { authorization: "Bearer source-token" } },
      ),
    ),
  );
  expect(bad.status).toBe(401);
});
test("verified installation identity cannot choose another configured tenant", async () => {
  shop = "other.myshopify.com";
  const result: any = await loader(
    argumentsFor(
      new Request(
        "https://app.test/app/email-agent-premium?shop=one.myshopify.com",
      ),
    ),
  );
  expect(result.data.configured).toBeFalse();
  expect(calls).toHaveLength(0);
});
