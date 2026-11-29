/** Per-shop scheduler secrets on worker routes, and per-shop storefront bridge signatures. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { cleanTables, db, removeTestDatabase } from "./agency-test-environment";

const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");
const W = await import("../../apps/admin/app/features/agency-setup/agency-worker-authorization.server");
const S = await import("../../apps/admin/app/features/email-engine/email-storefront-signed-request.server");
const agentsWorker = await import("../../apps/admin/app/routes/api.agents.worker");
// The native email worker is one-time only (a premium client has no such route).
const emailWorkerRoute = new URL("../../apps/admin/app/routes/api.email-automation.worker.tsx", import.meta.url);
const emailWorker = existsSync(emailWorkerRoute) ? await import(emailWorkerRoute.href) : null;
const whatsappWorker = await import("../../apps/admin/app/routes/api.whatsapp-worker");

const alpha = "alpha.myshopify.com";
const beta = "beta.myshopify.com";
const alphaSecret = "alpha-scheduler-secret-fake-000000000001";
const betaSecret = "beta-scheduler-secret-fake-0000000000002";
const envSecret = "env-worker-secret-fake-0000000000000003";
const post = (path: string, token: string, method = "POST") =>
  new Request(`https://app.example.com${path}`, { method, headers: { authorization: `Bearer ${token}` } });
const defaults = { secretEnv: "EMAIL_AUTOMATION_WORKER_SECRET", shopEnv: "EMAIL_AUTOMATION_SHOP", minLength: 1 };

beforeEach(async () => {
  await cleanTables();
  await C.saveAgencyChannelSettings(alpha, "scheduler", { secrets: { schedulerSecret: alphaSecret } });
  await C.saveAgencyChannelSettings(beta, "scheduler", { secrets: { schedulerSecret: betaSecret } });
});
afterAll(async () => removeTestDatabase());

describe("authorizeAgencyWorkerRequest", () => {
  test("a shop secret is accepted only for its own shop", async () => {
    expect(await W.authorizeAgencyWorkerRequest(post(`/x?shop=${alpha}`, alphaSecret), defaults, {})).toEqual({ ok: true, shop: alpha, via: "shop-secret" });
    const wrong = await W.authorizeAgencyWorkerRequest(post(`/x?shop=${beta}`, alphaSecret), defaults, {});
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.response.status).toBe(401);
    const noShop = await W.authorizeAgencyWorkerRequest(post(`/x`, alphaSecret), defaults, {});
    expect(noShop.ok).toBe(false);
  });
  test("env secret fallback respects the env-bound shop and minimum length", async () => {
    const env = { EMAIL_AUTOMATION_WORKER_SECRET: envSecret, EMAIL_AUTOMATION_SHOP: alpha };
    expect(await W.authorizeAgencyWorkerRequest(post(`/x?shop=${alpha}`, envSecret), defaults, env)).toEqual({ ok: true, shop: alpha, via: "environment" });
    expect((await W.authorizeAgencyWorkerRequest(post(`/x?shop=${beta}`, envSecret), defaults, env)).ok).toBe(false);
    expect(await W.authorizeAgencyWorkerRequest(post(`/x`, envSecret), defaults, env)).toEqual({ ok: true, shop: alpha, via: "environment" });
    expect(await W.authorizeAgencyWorkerRequest(post(`/x`, envSecret), defaults, { EMAIL_AUTOMATION_WORKER_SECRET: envSecret })).toEqual({ ok: true, shop: null, via: "environment" });
    expect((await W.authorizeAgencyWorkerRequest(post(`/x`, "short"), { ...defaults, minLength: 24 }, { EMAIL_AUTOMATION_WORKER_SECRET: "short" })).ok).toBe(false);
  });
  test("GET, missing token and malformed shop are refused", async () => {
    const get = await W.authorizeAgencyWorkerRequest(post(`/x?shop=${alpha}`, alphaSecret, "GET"), defaults, {});
    expect(!get.ok && get.response.status).toBe(401);
    const none = await W.authorizeAgencyWorkerRequest(post(`/x?shop=${alpha}`, ""), defaults, {});
    expect(!none.ok && none.response.status).toBe(401);
    const bad = await W.authorizeAgencyWorkerRequest(post(`/x?shop=evil.com`, alphaSecret), defaults, {});
    expect(!bad.ok && bad.response.status).toBe(400);
    expect(W.agencySecretsEqual("a", "")).toBe(false);
    expect(W.agencySecretsEqual("abc", "abc")).toBe(true);
  });
});

describe("worker routes", () => {
  test("agents worker mode=rollup writes AgentMetricDaily and a worker_heartbeat", async () => {
    await db.agentEvent.create({ data: { tenant: alpha, id: "e1", agent: "email", type: "sent", attrs: "{}", occurred_at: new Date() } });
    const response = await agentsWorker.action({ request: post(`/api/agents/worker?shop=${alpha}&mode=rollup`, alphaSecret) } as never);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.days).toBe(3);
    expect(await db.agentMetricDaily.findFirst({ where: { tenant: alpha, agent: "email", metric: "sent" } })).toMatchObject({ value: 1 });
    const heartbeat = await db.agentEvent.findFirst({ where: { tenant: alpha, type: "worker_heartbeat" } });
    expect(JSON.parse(heartbeat!.attrs).mode).toBe("rollup");
    expect(await db.agentMetricDaily.count({ where: { tenant: beta } })).toBe(0);
  });
  test("agents worker mode=marketing-history runs maintenance and a heartbeat (premium has no email worker)", async () => {
    const response = await agentsWorker.action({ request: post(`/api/agents/worker?shop=${alpha}&mode=marketing-history`, alphaSecret) } as never);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ maintained: true });
    const heartbeat = await db.agentEvent.findFirst({ where: { tenant: alpha, type: "worker_heartbeat" } });
    expect(JSON.parse(heartbeat!.attrs).mode).toBe("marketing-history");
    expect(await db.marketingRecord.count({ where: { shop: alpha, kind: "maintenance" } })).toBeGreaterThan(0);
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?shop=${beta}&mode=marketing-history`, alphaSecret) } as never)).status).toBe(401);
  });
  test("agents worker: wrong shop 401, GET 401, unknown mode 400", async () => {
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?shop=${beta}&mode=rollup`, alphaSecret) } as never)).status).toBe(401);
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?shop=${alpha}&mode=rollup`, alphaSecret, "GET") } as never)).status).toBe(401);
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?shop=${alpha}`, alphaSecret) } as never)).status).toBe(400);
  });
  test("agents worker env secret fallback", async () => {
    process.env.EMAIL_AUTOMATION_WORKER_SECRET = envSecret;
    process.env.EMAIL_AUTOMATION_SHOP = beta;
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?mode=rollup`, envSecret) } as never)).status).toBe(200);
    expect(await db.agentEvent.count({ where: { tenant: beta, type: "worker_heartbeat" } })).toBe(1);
    expect((await agentsWorker.action({ request: post(`/api/agents/worker?shop=${alpha}&mode=rollup`, envSecret) } as never)).status).toBe(401);
  });
  test.skipIf(!emailWorker)("email worker: per-shop secret, wrong shop and GET", async () => {
    expect((await emailWorker.action({ request: post(`/api/email-automation/worker?shop=${beta}`, alphaSecret) } as never)).status).toBe(401);
    expect((await emailWorker.action({ request: post(`/api/email-automation/worker?shop=${alpha}`, alphaSecret, "GET") } as never)).status).toBe(401);
    const ok = await emailWorker.action({ request: post(`/api/email-automation/worker?shop=${alpha}`, alphaSecret) } as never);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ processed: 0 });
    expect(await db.agentEvent.count({ where: { tenant: alpha, type: "worker_heartbeat" } })).toBe(1);
  });
  test("whatsapp worker: per-shop secret accepted, wrong shop and GET refused", async () => {
    expect((await whatsappWorker.action({ request: post(`/api/whatsapp-worker?shop=${alpha}`, betaSecret) } as never)).status).toBe(401);
    expect((await whatsappWorker.action({ request: post(`/api/whatsapp-worker?shop=${beta}`, betaSecret, "GET") } as never)).status).toBe(401);
    const ok = await whatsappWorker.action({ request: post(`/api/whatsapp-worker?shop=${beta}`, betaSecret) } as never);
    expect(ok.status).not.toBe(401);
    // Either processed (heartbeat) or held (error event): both are recorded for the authorized shop only.
    expect(await db.agentEvent.count({ where: { tenant: beta, type: { in: ["worker_heartbeat", "error"] } } })).toBe(1);
    expect(await db.agentEvent.count({ where: { tenant: alpha } })).toBe(0);
  });
});

describe("signed storefront requests", () => {
  const sign = (secret: string, body: string) => createHmac("sha256", secret).update(body).digest("hex");
  const req = (body: string, signature: string) =>
    new Request("https://app.example.com/api/email-automation/event", { method: "POST", body, headers: { "x-agency-email-signature": signature } });
  test("a shop's DB bridge secret verifies; another shop's secret fails", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { secrets: { bridgeSecret: "alpha-bridge-secret-fake-01" } });
    await C.saveAgencyChannelSettings(beta, "email", { secrets: { bridgeSecret: "beta-bridge-secret-fake-02" } });
    const body = JSON.stringify({ shop: alpha, event: "x" });
    const good = await S.readSignedEmailStorefrontRequest(req(body, sign("alpha-bridge-secret-fake-01", body)));
    expect(good).toMatchObject({ ok: true, shop: alpha, payload: { event: "x" } });
    const bad = await S.readSignedEmailStorefrontRequest(req(body, sign("beta-bridge-secret-fake-02", body)));
    expect(!bad.ok && bad.response.status).toBe(401);
  });
  test("env default secret, bound to EMAIL_AUTOMATION_SHOP", async () => {
    process.env.EMAIL_AUTOMATION_BRIDGE_SECRET = "env-bridge-secret-fake-03";
    const body = JSON.stringify({ shop: beta, event: "x" });
    expect(await S.readSignedEmailStorefrontRequest(req(body, sign("env-bridge-secret-fake-03", body)))).toMatchObject({ ok: true, shop: beta });
    process.env.EMAIL_AUTOMATION_SHOP = alpha;
    const refused = await S.readSignedEmailStorefrontRequest(req(body, sign("env-bridge-secret-fake-03", body)));
    expect(!refused.ok && refused.response.status).toBe(404);
    const shopless = JSON.stringify({ event: "x" });
    expect(await S.readSignedEmailStorefrontRequest(req(shopless, sign("env-bridge-secret-fake-03", shopless)))).toMatchObject({ ok: true, shop: alpha });
  });
  test("invalid JSON with a valid signature is 400; GET is 404", async () => {
    process.env.EMAIL_AUTOMATION_BRIDGE_SECRET = "env-bridge-secret-fake-03";
    process.env.EMAIL_AUTOMATION_SHOP = alpha;
    const body = "{not json";
    const result = await S.readSignedEmailStorefrontRequest(req(body, sign("env-bridge-secret-fake-03", body)));
    expect(!result.ok && result.response.status).toBe(400);
    const get = await S.readSignedEmailStorefrontRequest(new Request("https://app.example.com/x"));
    expect(!get.ok && get.response.status).toBe(404);
  });
});
