import { expect, test } from "bun:test";
import {
  buildSchedulerRequests,
  CLIENT_PLUGIN_TIER,
  maskSchedulerRequest,
  SCHEDULER_JOB_CATALOG,
  SCHEDULER_JOBS,
  SCHEDULER_LOOP,
  schedulerJobsForTier,
  schedulerLoopForTier,
} from "../../scripts/agency-scheduler.mjs";
import { readFileSync } from "node:fs";
import { clientPluginTier } from "../../apps/admin/app/features/plugin-dashboard/plugin-tier";

const env = {
  AGENCY_APP_URL: "https://admin.example.test/",
  AGENCY_SHOP: "client.myshopify.com",
  AGENCY_SCHEDULER_SECRET: "s".repeat(28) + "WXYZ",
};

test("builds one POST per job with the shop, mode and bearer secret", () => {
  const requests = buildSchedulerRequests(env, Object.keys(schedulerJobsForTier("all")), "all");
  expect(requests.map((r) => [r.job, r.method, r.url])).toEqual([
    ["email", "POST", "https://admin.example.test/api/email-automation/worker?shop=client.myshopify.com"],
    ["whatsapp", "POST", "https://admin.example.test/api/whatsapp-worker?shop=client.myshopify.com"],
    ["derive", "POST", "https://admin.example.test/api/email-automation/worker?shop=client.myshopify.com&mode=derive"],
    ["pinterest", "POST", "https://admin.example.test/api/agents/worker?shop=client.myshopify.com&mode=pinterest-events"],
    ["rollup", "POST", "https://admin.example.test/api/agents/worker?shop=client.myshopify.com&mode=rollup"],
  ]);
  for (const r of requests)
    expect(r.headers.Authorization).toBe(`Bearer ${env.AGENCY_SCHEDULER_SECRET}`);
});

test("rejects unsafe or incomplete configuration", () => {
  const bad = (patch: Record<string, string>, jobs = ["email"]) => () =>
    buildSchedulerRequests({ ...env, ...patch }, jobs, "all");
  expect(bad({ AGENCY_APP_URL: "http://admin.example.test" })).toThrow(/https/);
  expect(bad({ AGENCY_APP_URL: "http://localhost:3000" })).toThrow(/https/);
  expect(bad({ AGENCY_APP_URL: "https://u:p@admin.example.test" })).toThrow(/credentials/);
  expect(bad({ AGENCY_APP_URL: "not a url" })).toThrow(/absolute/);
  expect(bad({ AGENCY_SHOP: "evil.example.com" })).toThrow(/myshopify/);
  expect(bad({ AGENCY_SCHEDULER_SECRET: "short" })).toThrow(/32/);
  expect(bad({}, ["nope"])).toThrow(/Unknown job/);
  expect(bad({}, [])).toThrow(/at least one/);
  expect(
    buildSchedulerRequests(
      { ...env, AGENCY_APP_URL: "http://localhost:3000", AGENCY_SCHEDULER_ALLOW_HTTP: "true" },
      ["email"],
      "all",
    )[0].url,
  ).toBe("http://localhost:3000/api/email-automation/worker?shop=client.myshopify.com");
});

test("dry-run output masks the secret", () => {
  const [request] = buildSchedulerRequests(env, ["rollup"]);
  const masked = maskSchedulerRequest(request);
  expect(masked.headers.Authorization).toBe("Bearer ********WXYZ");
  expect(JSON.stringify(masked)).not.toContain("ssss");
  expect(request.headers.Authorization).toContain("ssss");
});

test("the scheduler tier literal matches the client's plugin tier (\"all\" in the template; the scaffold rewrites both)", () => {
  expect(CLIENT_PLUGIN_TIER).toBe(clientPluginTier);
  expect(readFileSync(new URL("../../scripts/agency-scheduler.mjs", import.meta.url), "utf8")).toContain(
    `export const CLIENT_PLUGIN_TIER = "${CLIENT_PLUGIN_TIER}";`,
  );
  expect(SCHEDULER_JOBS).toEqual(schedulerJobsForTier(CLIENT_PLUGIN_TIER));
  expect(SCHEDULER_LOOP).toEqual(schedulerLoopForTier(CLIENT_PLUGIN_TIER));
});

test("every catalog job declares the tiers it runs in", () => {
  for (const spec of Object.values(SCHEDULER_JOB_CATALOG) as { tiers: string[] }[]) {
    expect(spec.tiers.length).toBeGreaterThan(0);
    for (const tier of spec.tiers) expect(["all", "one-time", "premium"]).toContain(tier);
  }
});

test("one-time and all tiers keep the native email schedule without double-running maintenance", () => {
  for (const tier of ["all", "one-time"]) {
    expect(Object.keys(schedulerJobsForTier(tier))).toEqual(["email", "whatsapp", "derive", "pinterest", "rollup"]);
    expect(schedulerLoopForTier(tier)).toEqual({
      every: { email: 1, whatsapp: 1, pinterest: 15 },
      daily: { rollup: "02:30", derive: "03:10" },
    });
  }
});

test("premium tier runs marketing-history maintenance instead of the pruned native email worker", () => {
  expect(Object.keys(schedulerJobsForTier("premium"))).toEqual(["whatsapp", "marketing", "pinterest", "rollup"]);
  expect(schedulerLoopForTier("premium")).toEqual({
    every: { whatsapp: 1, marketing: 1, pinterest: 15 },
    daily: { rollup: "02:30" },
  });
  const requests = buildSchedulerRequests(env, ["marketing"], "premium");
  expect(requests[0].url).toBe(
    "https://admin.example.test/api/agents/worker?shop=client.myshopify.com&mode=marketing-history",
  );
  expect(() => buildSchedulerRequests(env, ["email"], "premium")).toThrow(/Unknown job/);
  expect(() => buildSchedulerRequests(env, ["derive"], "premium")).toThrow(/Unknown job/);
  expect(() => buildSchedulerRequests(env, ["marketing"], "all")).toThrow(/Unknown job/);
  expect(() => schedulerJobsForTier("gold")).toThrow(/tier/);
});
