/** Shared setup for agency-setup and agent-telemetry tests (not a test file). Import before any app module. */
import { mock } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_KEY = Buffer.alloc(32, 7).toString("base64");
export const OTHER_KEY = Buffer.alloc(32, 9).toString("base64");
// Bun shares one module registry (so one Prisma client from db.server) across files in a combined
// `bun test ./tests` run. Prisma rereads DATABASE_URL when it reconnects, so ensureTestDatabase() disconnects
// and points the shared client back at this temp database whenever another file has changed it.
const dir = mkdtempSync(join(tmpdir(), "agency-wave-b-"));
const databaseUrl = `file:${join(dir, "agency.db")}`;
process.env.DATABASE_URL = databaseUrl;
process.env.AGENCY_SETTINGS_ENCRYPTION_KEY = TEST_KEY;
process.env.SHOPIFY_APP_URL = "https://app.example.com";

/** Mutable session returned by the mocked authenticate.admin. */
export const auth = {
  session: {
    shop: "alpha.myshopify.com",
    isOnline: true,
    onlineAccessInfo: { associated_user: { id: 1, account_owner: true, email: "o@example.com" } },
  } as Record<string, any>,
};
export const ownerSession = (shop = "alpha.myshopify.com") => ({
  shop,
  isOnline: true,
  onlineAccessInfo: { associated_user: { id: 1, account_owner: true, email: "o@example.com" } },
});
const shopFacts = {
  name: "S",
  email: "o@example.com",
  ianaTimezone: "America/New_York",
  currencyCode: "USD",
  primaryDomain: { url: "https://shop.example.com", host: "shop.example.com" },
  billingAddress: { formatted: ["1 Main St"] },
};
/** Context returned by the mocked authenticate.webhook (tests set it before calling a webhook route). */
export const webhook = { context: {} as Record<string, unknown> };
const agencyShopifyServerMock = () => ({
  default: {},
  authenticate: {
    admin: async () => ({
      session: auth.session,
      admin: { graphql: async () => Response.json({ data: { shop: shopFacts } }) },
    }),
    webhook: async () => webhook.context,
    public: {},
    flow: {},
  },
  unauthenticated: { admin: async () => ({ admin: {} }) },
  apiVersion: "2026-10",
  login: async () => null,
  registerWebhooks: async () => null,
  sessionStorage: {},
  addDocumentResponseHeaders: () => {},
});
/**
 * Bun shares one module registry, so a later file's shopify.server mock replaces this one for files that ran
 * this module earlier; cleanTables() re-applies it so each test sees this harness's auth again.
 */
export function applyAgencyShopifyServerMock() {
  mock.module("../../apps/admin/app/shopify.server", agencyShopifyServerMock);
}
applyAgencyShopifyServerMock();

export const { default: db } = await import("../../apps/admin/app/db.server");
const migrations = new URL("../../apps/admin/prisma/migrations/", import.meta.url);
let migratedUrl = "";
export async function ensureTestDatabase() {
  if (process.env.DATABASE_URL === databaseUrl && migratedUrl === databaseUrl) return;
  await db.$disconnect().catch(() => {});
  process.env.DATABASE_URL = databaseUrl;
  for (const name of readdirSync(migrations).filter((n) => n.startsWith("20")).sort())
    for (const statement of readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8").split(";").filter((s) => s.trim()))
      try {
        await db.$executeRawUnsafe(statement);
      } catch (error) {
        if (!/already exists|duplicate column/i.test(String((error as Error)?.message))) throw error;
      }
  migratedUrl = databaseUrl;
}
await ensureTestDatabase();

export async function cleanTables(extra: string[] = []) {
  applyAgencyShopifyServerMock();
  webhook.context = {};
  await ensureTestDatabase();
  for (const t of ["AgencyChannelSettings", "AgentEvent", "AgentMetricDaily", "EmailAutomationJob", "EmailAutomationPackage", "EmailAutomationPackageRevision", "MarketingRecord", ...extra])
    await db.$executeRawUnsafe(`DELETE FROM "${t}"`);
  process.env.AGENCY_SETTINGS_ENCRYPTION_KEY = TEST_KEY;
  delete process.env.WHATSAPP_ENCRYPTION_KEY;
  for (const name of ["EMAIL_AUTOMATION_SHOP", "RESEND_API_KEY", "EMAIL_AUTOMATION_WEBHOOK_SECRET", "EMAIL_AUTOMATION_BRIDGE_SECRET", "EMAIL_AUTOMATION_WORKER_SECRET", "EMAIL_AUTOMATION_FROM", "EMAIL_AUTOMATION_TIMEZONE", "EMAIL_TRACKING_ENABLED", "EMAIL_AUTOMATION_STORE_CURRENCY", "WHATSAPP_WORKER_SECRET", "WHATSAPP_SHOP"])
    delete process.env[name];
  auth.session = ownerSession();
}

// Shared by every file in tests/agency-setup and tests/agent-telemetry: remove only when the process exits,
// so one file's afterAll cannot delete the database a later file in the same run still uses.
process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
export function removeTestDatabase() {}
