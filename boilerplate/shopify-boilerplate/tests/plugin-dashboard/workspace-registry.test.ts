import { shopifyServerMock } from "../support/shopify-server-mock";
import { afterAll, expect, mock, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const directory = mkdtempSync(join(tmpdir(), "plugin-workspaces-"));
const file = join(directory, "preview.sqlite");
process.env.DATABASE_URL = `file:${file}`;
const database = new Database(file);
const migrations = new URL(
  "../../apps/admin/prisma/migrations/",
  import.meta.url,
);
for (const migration of readdirSync(migrations).sort()) {
  if (!migration.startsWith("20")) continue;
  database.exec(
    readFileSync(new URL(`${migration}/migration.sql`, migrations), "utf8"),
  );
}
database.close();
let owner = true;
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: {
    admin: async () => ({
      session: {
        shop: "one.myshopify.com",
        isOnline: true,
        onlineAccessInfo: { associated_user: { account_owner: owner } },
      },
    }),
  },
}));
const { addPluginWorkspace, readPluginWorkspaceSummaries } =
  await import("../../apps/admin/app/features/plugin-dashboard/plugin-workspaces.server");
const { action } = await import("../../apps/admin/app/routes/app.plugins");
const { pluginCatalog } = await import(
  "../../apps/admin/app/features/plugin-dashboard/plugin-catalog"
);
// A client lists only its own tier's plugins, so use ids from its catalog.
const [first, second] = pluginCatalog.map((plugin) => plugin.id);
const { default: db } = await import("../../apps/admin/app/db.server");
afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});
test("added plugins persist per shop without enabling delivery and duplicate adds are idempotent", async () => {
  expect(
    (await readPluginWorkspaceSummaries("one.myshopify.com")).filter(
      (p) => p.added,
    ),
  ).toHaveLength(0);
  await addPluginWorkspace("one.myshopify.com", first);
  await addPluginWorkspace("one.myshopify.com", first);
  expect(
    (await readPluginWorkspaceSummaries("one.myshopify.com")).find(
      (p) => p.id === first,
    ),
  ).toEqual({ id: first, added: true, active: false });
  expect(
    (await readPluginWorkspaceSummaries("two.myshopify.com")).some(
      (p) => p.added,
    ),
  ).toBe(false);
  expect(
    await db.emailAutomationPackage.findUnique({
      where: { shop: "one.myshopify.com" },
    }),
  ).toBeNull();
  await expect(
    addPluginWorkspace("one.myshopify.com", "unknown"),
  ).rejects.toBeInstanceOf(Response);
});
test("plugin registration requires owner access and a same-origin POST", async () => {
  const request = (origin: string) =>
    new Request("https://app.test/app/plugins", {
      method: "POST",
      headers: { origin },
      body: new URLSearchParams({ pluginId: second }),
    });
  const args = (request: Request) =>
    ({ request, params: {}, context: {} }) as any;
  owner = false;
  await expect(
    action(args(request("https://app.test"))),
  ).rejects.toBeInstanceOf(Response);
  owner = true;
  await expect(
    action(args(request("https://evil.test"))),
  ).rejects.toBeInstanceOf(Response);
  await action(args(request("https://app.test")));
  expect(
    (await readPluginWorkspaceSummaries("one.myshopify.com")).find(
      (p) => p.id === second,
    )?.added,
  ).toBe(true);
});
