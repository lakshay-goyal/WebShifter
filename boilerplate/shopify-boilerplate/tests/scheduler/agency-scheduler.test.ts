import { expect, test } from "bun:test";
import {
  buildSchedulerRequests,
  maskSchedulerRequest,
  SCHEDULER_JOBS,
} from "../../scripts/agency-scheduler.mjs";

const env = {
  AGENCY_APP_URL: "https://admin.example.test/",
  AGENCY_SHOP: "client.myshopify.com",
  AGENCY_SCHEDULER_SECRET: "s".repeat(28) + "WXYZ",
};

test("builds one POST per job with the shop, mode and bearer secret", () => {
  const requests = buildSchedulerRequests(env, Object.keys(SCHEDULER_JOBS));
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
    buildSchedulerRequests({ ...env, ...patch }, jobs);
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
