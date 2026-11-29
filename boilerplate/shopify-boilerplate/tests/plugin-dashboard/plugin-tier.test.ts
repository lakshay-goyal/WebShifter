import { expect, test } from "bun:test";
import {
  allPluginCatalog,
  pluginCatalog,
} from "../../apps/admin/app/features/plugin-dashboard/plugin-catalog";
import { clientPluginTier } from "../../apps/admin/app/features/plugin-dashboard/plugin-tier";

test("every plugin declares exactly one tier", () => {
  for (const plugin of allPluginCatalog)
    expect(["one-time", "premium"]).toContain(plugin.tier);
  for (const tier of ["one-time", "premium"])
    expect(allPluginCatalog.filter((p) => p.tier === tier)).toHaveLength(3);
});

test("the client lists only its own tier's plugins", () => {
  const tiers = new Set(pluginCatalog.map((plugin) => plugin.tier));
  if (clientPluginTier === "all") expect([...tiers].sort()).toEqual(["one-time", "premium"]);
  else expect([...tiers]).toEqual([clientPluginTier]);
});

test("every plugin link opens a route that exists in this client", async () => {
  const { existsSync } = await import("node:fs");
  const routes = new URL("../../apps/admin/app/routes/", import.meta.url);
  for (const plugin of pluginCatalog)
    for (const href of [plugin.href, ...plugin.links.map((link) => link.href)]) {
      const name = `app.${href.replace(/^\/app\//, "")}.tsx`;
      expect(existsSync(new URL(name, routes))).toBe(true);
    }
});
