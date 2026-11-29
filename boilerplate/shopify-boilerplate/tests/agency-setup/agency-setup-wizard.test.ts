/** /app/setup loader and action: secret hints only, owner and same-origin checks, DNS check. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { auth, cleanTables, db, removeTestDatabase } from "./agency-test-environment";

const H = await import("../../apps/admin/app/features/agency-setup/agency-setup-request-handlers.server");
const N = await import("../../apps/admin/app/features/agency-setup/email-sending-domain-dns-check.server");
const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");

const shop = "alpha.myshopify.com";
const origin = "https://app.example.com";
const fakeResend = "re_FAKEwizardKEY99887766";
const unwrap = (value: any) => (value && typeof value === "object" && "data" in value && "init" in value ? value.data : value);
const loaderData = async () => unwrap(await H.loader({ request: new Request(`${origin}/app/setup`), params: {}, context: {} } as never));
const act = async (fields: Record<string, string>, headers: Record<string, string> = { origin }) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  const result: any = await H.action({ request: new Request(`${origin}/app/setup`, { method: "POST", body, headers }), params: {}, context: {} } as never);
  return { body: unwrap(result), status: result?.init?.status ?? 200 };
};
const emailForm = (extra: Record<string, string> = {}) => ({
  intent: "save-email", storeName: "Store", storeUrl: "https://shop.example.com", fromName: "Store", fromAddress: "hello@shop.example.com",
  postalAddress: "1 Main St", preferencesUrl: "https://shop.example.com/prefs", timezone: "America/New_York", storeCurrency: "usd", ...extra,
});

beforeEach(() => cleanTables());
afterAll(async () => removeTestDatabase());

describe("setup loader", () => {
  test("returns the checklist and secret hints, never plaintext secrets; caches the shop timezone", async () => {
    expect((await act(emailForm({ resendApiKey: fakeResend }))).body.ok).toBe(true);
    const data = await loaderData();
    expect(Array.isArray(data.checklist)).toBe(true);
    const item = (id: string) => data.checklist.find((c: { id: string }) => c.id === id);
    expect(item("resend").done).toBe(true);
    expect(item("sender").done).toBe(true);
    expect(item("encryption").done).toBe(true);
    expect(item("scheduler").done).toBe(false);
    expect(data.email.secrets.resendApiKey).toMatchObject({ set: true, last4: "7766" });
    expect(JSON.stringify(data)).not.toContain(fakeResend);
    expect(data.email.values.storeCurrency).toBe("USD");
    expect(data.facts.timezone).toBe("America/New_York");
    const telemetry = await C.loadAgencyChannelSettings(shop, "telemetry");
    expect(telemetry.settings).toMatchObject({ shopTimezone: "America/New_York", shopCurrency: "USD" });
    expect(data.scheduler.jobs.map((j: { url: string }) => j.url)).toContain(`https://app.example.com/api/agents/worker?shop=${shop}&mode=rollup`);
  });
  test("scheduler jobs follow the plugin tier: premium has no native email worker", () => {
    const ids = (tier: "all" | "one-time" | "premium") =>
      H.buildAgencySchedulerJobs(shop, "https://app.example.com", tier).map((job) => job.id);
    expect(ids("all")).toEqual(["email", "whatsapp", "derive", "pinterest", "rollup"]);
    expect(ids("one-time")).toEqual(["email", "whatsapp", "derive", "pinterest", "rollup"]);
    expect(ids("premium")).toEqual(["whatsapp", "marketing", "pinterest", "rollup"]);
    const premiumUrls = H.buildAgencySchedulerJobs(shop, "https://app.example.com", "premium").map((job) => job.url);
    expect(premiumUrls.some((url) => url.includes("/api/email-automation/"))).toBe(false);
    expect(premiumUrls).toContain(`https://app.example.com/api/agents/worker?shop=${shop}&mode=marketing-history`);
  });
});

describe("setup action", () => {
  test("save-email persists and validates the Resend key", async () => {
    const bad = await act(emailForm({ resendApiKey: "sk_not_resend_key" }));
    expect([bad.status, bad.body.ok]).toEqual([400, false]);
    expect(bad.body.message).toContain("re_");
    expect(await db.agencyChannelSettings.count()).toBe(0);
    const badCurrency = await act(emailForm({ storeCurrency: "dollars" }));
    expect(badCurrency.status).toBe(400);
    const good = await act(emailForm({ resendApiKey: fakeResend, sendingDomain: "Shop.Example.com" }));
    expect(good.body.ok).toBe(true);
    const stored = await C.loadAgencyChannelSettings(shop, "email");
    expect(stored.settings).toMatchObject({ fromAddress: "hello@shop.example.com", storeCurrency: "USD", sendingDomain: "shop.example.com" });
    expect(await C.readAgencyChannelSecret(shop, "email", "resendApiKey")).toBe(fakeResend);
    // Saving again with an empty key field keeps the stored key.
    await act(emailForm({ fromName: "Renamed" }));
    expect(await C.readAgencyChannelSecret(shop, "email", "resendApiKey")).toBe(fakeResend);
  });
  test("generate-scheduler-secret reveals once; the loader then shows only last4", async () => {
    const result = await act({ intent: "generate-scheduler-secret" });
    const secret = result.body.revealed.value as string;
    expect(secret.length).toBeGreaterThanOrEqual(40);
    const data = await loaderData();
    expect(data.scheduler.secret).toMatchObject({ set: true, last4: secret.slice(-4) });
    expect(JSON.stringify(data)).not.toContain(secret);
    expect(data.checklist.find((c: { id: string }) => c.id === "scheduler").done).toBe(true);
    await act({ intent: "clear-scheduler-secret" });
    expect(await C.readAgencyChannelSecret(shop, "scheduler", "schedulerSecret")).toBe("");
  });
  test("non-owner is refused with 403", async () => {
    auth.session = { ...auth.session, onlineAccessInfo: { associated_user: { id: 2, account_owner: false } } };
    const error = await act({ intent: "generate-scheduler-secret" }).catch((e) => e);
    expect(error).toBeInstanceOf(Response);
    expect(error.status).toBe(403);
    expect(await db.agencyChannelSettings.count()).toBe(0);
  });
  test("cross-origin post is refused with 403", async () => {
    const error = await act({ intent: "generate-scheduler-secret" }, { origin: "https://evil.example.net" }).catch((e) => e);
    expect(error).toBeInstanceOf(Response);
    expect(error.status).toBe(403);
    const missing = await act({ intent: "generate-scheduler-secret" }, {}).catch((e) => e);
    expect(missing.status).toBe(403);
    expect(await db.agencyChannelSettings.count()).toBe(0);
  });
  test("unknown intent is a 400 result", async () => {
    expect((await act({ intent: "nope" })).status).toBe(400);
  });
});

describe("checkEmailSendingDomainDns", () => {
  const records: Record<string, string[][]> = {
    "send.mail.example.com": [["v=spf1 include:amazonses.com ~all"]],
    "resend._domainkey.mail.example.com": [["p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCB", "iQKBgQC"]],
    "_dmarc.mail.example.com": [["v=DMARC1; p=quarantine"]],
  };
  const resolver = async (name: string) => {
    if (records[name]) return records[name];
    throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
  };
  test("passes when SPF, DKIM and DMARC are published", async () => {
    const result = await N.checkEmailSendingDomainDns("Owner@Mail.Example.com.", resolver);
    expect(result.domain).toBe("mail.example.com");
    expect(result.records.map((r) => [r.name, r.pass])).toEqual([["SPF", true], ["DKIM", true], ["DMARC", true]]);
    expect(result.records[0].host).toBe("send.mail.example.com");
    expect(result.records[2].detail).toContain("quarantine");
  });
  test("fails each missing or wrong record", async () => {
    const result = await N.checkEmailSendingDomainDns("other.example.com", async (name) =>
      name === "other.example.com" ? [["v=spf1 include:_spf.google.com ~all"]] : []);
    expect(result.records.map((r) => [r.name, r.pass])).toEqual([["SPF", false], ["DKIM", false], ["DMARC", false]]);
    expect(result.records[0].detail).toContain("does not include");
    expect(() => N.normalizeSendingDomain("not a domain")).toThrow();
  });
});
