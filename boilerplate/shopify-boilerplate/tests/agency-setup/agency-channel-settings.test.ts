/** Secret encryption, per-shop channel settings and the email runtime settings read boundary. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { OTHER_KEY, TEST_KEY, cleanTables, db, removeTestDatabase } from "./agency-test-environment";

const E = await import("../../apps/admin/app/lib/agency-secret-encryption.server");
const C = await import("../../apps/admin/app/features/agency-setup/agency-channel-settings.server");
const R = await import("../../apps/admin/app/features/email-marketing/email-runtime-settings.server");

const alpha = "alpha.myshopify.com";
const beta = "beta.myshopify.com";
const fakeResend = "re_FAKEtestKEY1234567890";

beforeEach(() => cleanTables());
afterAll(async () => removeTestDatabase());

describe("agency secret encryption", () => {
  const key = Buffer.from(TEST_KEY, "base64");
  test("round trip with the same aad", () => {
    const envelope = E.encryptAgencySecret("s3cret-value", "aad:a", key);
    expect(envelope.startsWith("v1.")).toBe(true);
    expect(envelope).not.toContain("s3cret-value");
    expect(E.decryptAgencySecret(envelope, "aad:a", key)).toBe("s3cret-value");
  });
  test("decrypt with another aad or key fails", () => {
    const envelope = E.encryptAgencySecret("s3cret-value", "aad:a", key);
    expect(() => E.decryptAgencySecret(envelope, "aad:b", key)).toThrow();
    expect(() => E.decryptAgencySecret(envelope, "aad:a", Buffer.from(OTHER_KEY, "base64"))).toThrow();
    expect(() => E.decryptAgencySecret("v2.x.y.z", "aad:a", key)).toThrow();
  });
  test("missing or short key throws; WHATSAPP_ENCRYPTION_KEY is a fallback", () => {
    expect(() => E.readAgencySettingsEncryptionKey({})).toThrow(/AGENCY_SETTINGS_ENCRYPTION_KEY/);
    expect(() => E.readAgencySettingsEncryptionKey({ AGENCY_SETTINGS_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") })).toThrow();
    expect(E.isAgencySettingsEncryptionConfigured({})).toBe(false);
    const fallback = E.readAgencySettingsEncryptionKey({ WHATSAPP_ENCRYPTION_KEY: OTHER_KEY });
    expect(fallback.equals(Buffer.from(OTHER_KEY, "base64"))).toBe(true);
    delete process.env.AGENCY_SETTINGS_ENCRYPTION_KEY;
    process.env.WHATSAPP_ENCRYPTION_KEY = OTHER_KEY;
    const envelope = E.encryptAgencySecret("x", "aad");
    expect(E.decryptAgencySecret(envelope, "aad", Buffer.from(OTHER_KEY, "base64"))).toBe("x");
    delete process.env.WHATSAPP_ENCRYPTION_KEY;
    expect(() => E.encryptAgencySecret("x", "aad")).toThrow();
  });
});

describe("agency channel settings", () => {
  test("save merges settings (undefined keeps, null deletes) and encrypts secrets at rest", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { settings: { fromName: "A", timezone: "UTC" }, secrets: { resendApiKey: fakeResend } });
    const view = await C.saveAgencyChannelSettings(alpha, "email", { settings: { fromName: undefined, timezone: null, storeName: "S" } });
    expect(view.settings).toEqual({ fromName: "A", storeName: "S" });
    expect(view.secrets.resendApiKey).toMatchObject({ set: true, last4: "7890" });
    const raw = await db.agencyChannelSettings.findUnique({ where: { shop_channel: { shop: alpha, channel: "email" } } });
    expect(raw!.secrets).not.toContain(fakeResend);
    expect(raw!.secrets).not.toContain("FAKEtest");
    expect(JSON.stringify(view)).not.toContain(fakeResend);
    expect(await C.readAgencyChannelSecret(alpha, "email", "resendApiKey")).toBe(fakeResend);
  });
  test("hints show last4 only for values of 12+ characters", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { secrets: { webhookSecret: "short1234", bridgeSecret: "abcdefghijkl" } });
    const view = await C.loadAgencyChannelSettings(alpha, "email");
    expect(view.secrets.webhookSecret.last4).toBe("");
    expect(view.secrets.bridgeSecret.last4).toBe("ijkl");
    expect(C.maskAgencySecretLast4("12345678901")).toBe("");
  });
  test("empty string keeps, null clears a secret", async () => {
    await C.saveAgencyChannelSettings(alpha, "scheduler", { secrets: { schedulerSecret: "scheduler-secret-0001" } });
    await C.saveAgencyChannelSettings(alpha, "scheduler", { secrets: { schedulerSecret: "" } });
    expect(await C.readAgencyChannelSecret(alpha, "scheduler", "schedulerSecret")).toBe("scheduler-secret-0001");
    const view = await C.saveAgencyChannelSettings(alpha, "scheduler", { secrets: { schedulerSecret: null } });
    expect(view.secrets.schedulerSecret).toBeUndefined();
    expect(await C.readAgencyChannelSecret(alpha, "scheduler", "schedulerSecret")).toBe("");
  });
  test("per-shop isolation, including copied ciphertext", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { settings: { fromName: "A" }, secrets: { resendApiKey: fakeResend } });
    expect((await C.loadAgencyChannelSettings(beta, "email")).settings).toEqual({});
    expect(await C.readAgencyChannelSecret(beta, "email", "resendApiKey")).toBe("");
    const raw = await db.agencyChannelSettings.findUnique({ where: { shop_channel: { shop: alpha, channel: "email" } } });
    await db.agencyChannelSettings.create({ data: { shop: beta, channel: "email", settings: "{}", secrets: raw!.secrets } });
    expect(await C.readAgencyChannelSecret(beta, "email", "resendApiKey")).toBe("");
  });
  test("unknown secret fields and multi-line secrets are rejected", async () => {
    await expect(C.saveAgencyChannelSettings(alpha, "email", { secrets: { password: "x".repeat(20) } })).rejects.toThrow(/Unknown secret field/);
    await expect(C.saveAgencyChannelSettings(alpha, "email", { secrets: { resendApiKey: "a\nb" } })).rejects.toThrow();
  });
  test("a rotated key reads as empty instead of throwing", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { secrets: { resendApiKey: fakeResend } });
    process.env.AGENCY_SETTINGS_ENCRYPTION_KEY = OTHER_KEY;
    expect(await C.readAgencyChannelSecret(alpha, "email", "resendApiKey")).toBe("");
    expect((await C.loadAgencyChannelSettings(alpha, "email")).secrets.resendApiKey.set).toBe(true);
  });
  test("deleteAgencyShopSettings removes only that shop", async () => {
    await C.saveAgencyChannelSettings(alpha, "email", { settings: { a: 1 } });
    await C.saveAgencyChannelSettings(beta, "email", { settings: { b: 1 } });
    await C.deleteAgencyShopSettings(alpha);
    expect(await db.agencyChannelSettings.count()).toBe(1);
    expect((await C.loadAgencyChannelSettings(beta, "email")).settings).toEqual({ b: 1 });
  });
});

describe("email runtime settings", () => {
  const delivery = { storeName: "Bundle", storeUrl: "https://bundle.example.com", fromName: "Bundle", fromAddress: "b@example.com", replyTo: "", postalAddress: "1 Bundle St", preferencesUrl: "https://bundle.example.com/p", inactivitySeconds: 3600, timezone: "UTC", globalCapCount: 0, globalCapDays: 7, quietHoursStart: "", quietHoursEnd: "" };
  const install = (shop: string, payload: Record<string, unknown>) =>
    db.emailAutomationPackage.create({ data: { shop, payload: JSON.stringify(payload), revision: "r1", active: true } });
  test("env defaults, then bundle delivery, then the wizard overlay", async () => {
    process.env.EMAIL_AUTOMATION_FROM = "env@example.com";
    let s = await R.getEmailRuntimeSettings(alpha);
    expect([s.source, s.fromAddress]).toEqual(["environment", "env@example.com"]);
    await install(alpha, { delivery });
    s = await R.getEmailRuntimeSettings(alpha);
    expect([s.source, s.fromAddress, s.storeName]).toEqual(["bundle", "b@example.com", "Bundle"]);
    await C.saveAgencyChannelSettings(alpha, "email", { settings: { fromAddress: "wizard@example.com", fromName: "", globalCapCount: "3" } });
    s = await R.getEmailRuntimeSettings(alpha);
    expect([s.source, s.fromAddress, s.fromName, s.storeName, s.globalCapCount]).toEqual(["database", "wizard@example.com", "Bundle", "Bundle", 3]);
    // Another shop is unaffected.
    expect((await R.getEmailRuntimeSettings(beta)).source).toBe("environment");
  });
  test("delivery credentials: DB first, env only when EMAIL_AUTOMATION_SHOP is unset or equal", async () => {
    process.env.RESEND_API_KEY = "re_ENVfake0000000000";
    process.env.EMAIL_AUTOMATION_WEBHOOK_SECRET = "whsec_envfake";
    expect((await R.getEmailDeliveryCredentials(alpha)).resendApiKey).toBe("re_ENVfake0000000000");
    await C.saveAgencyChannelSettings(alpha, "email", { settings: { trackingEnabled: "true", storeCurrency: "EUR" }, secrets: { resendApiKey: fakeResend } });
    let creds = await R.getEmailDeliveryCredentials(alpha);
    expect(creds).toMatchObject({ resendApiKey: fakeResend, webhookSecret: "whsec_envfake", trackingEnabled: "true", storeCurrency: "EUR" });
    process.env.EMAIL_AUTOMATION_SHOP = alpha;
    expect((await R.getEmailDeliveryCredentials(beta)).resendApiKey).toBe("");
    expect((await R.getEmailDeliveryCredentials(beta)).webhookSecret).toBe("");
    creds = await R.getEmailDeliveryCredentials(alpha);
    expect(creds.webhookSecret).toBe("whsec_envfake");
    process.env.EMAIL_AUTOMATION_SHOP = beta;
    creds = await R.getEmailDeliveryCredentials(alpha);
    expect([creds.resendApiKey, creds.webhookSecret]).toEqual([fakeResend, ""]);
  });
  test("no EMAIL_AUTOMATION_SHOP is required for wizard-only shops", async () => {
    await C.saveAgencyChannelSettings(beta, "email", { secrets: { resendApiKey: fakeResend, bridgeSecret: "bridge-secret-beta-0001" } });
    const creds = await R.getEmailDeliveryCredentials(beta);
    expect([creds.resendApiKey, creds.bridgeSecret, creds.trackingEnabled]).toEqual([fakeResend, "bridge-secret-beta-0001", ""]);
  });
});
