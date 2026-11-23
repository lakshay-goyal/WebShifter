import { expect, test } from "bun:test";
import {
  ensureDefinition,
  publishSettings,
  readSettings,
  saveSettings,
  requireSettingsOwner,
} from "../../apps/admin/app/lib/settings.server";
import { parseStoreSettings } from "../../packages/commerce-core/src/settings";
test("owner boundary rejects offline and non-owner sessions", () => {
  expect(() => requireSettingsOwner({ isOnline: false })).toThrow();
  expect(() =>
    requireSettingsOwner({
      isOnline: true,
      onlineAccessInfo: { associated_user: { account_owner: false } },
    }),
  ).toThrow();
  expect(() =>
    requireSettingsOwner({
      isOnline: true,
      onlineAccessInfo: { associated_user: { account_owner: true } },
    }),
  ).not.toThrow();
});
test("definition setup is idempotent and draft/published writes read back exact settings", async () => {
  let definitions = 0;
  const records = new Map<string, any>();
  const admin = {
    graphql: async (
      query: string,
      options?: { variables?: Record<string, any> },
    ) => {
      const v = options?.variables!;
      if (query.includes("query SettingsDefinition"))
        return Response.json({
          data: {
            metaobjectDefinitionByType: definitions ? { id: "1" } : null,
          },
        });
      if (query.includes("mutation SettingsDefinitionCreate")) {
        definitions++;
        return Response.json({
          data: {
            metaobjectDefinitionCreate: {
              metaobjectDefinition: { id: "1" },
              userErrors: [],
            },
          },
        });
      }
      if (query.includes("mutation SettingsSave")) {
        records.set(v.handle.handle, v.metaobject);
        return Response.json({
          data: {
            metaobjectUpsert: { metaobject: { id: "1" }, userErrors: [] },
          },
        });
      }
      return Response.json({
        data: {
          metaobjectByHandle: records.has(v.handle.handle)
            ? { ...records.get(v.handle.handle), updatedAt: "now" }
            : null,
        },
      });
    },
  };
  await ensureDefinition(admin);
  await ensureDefinition(admin);
  expect(definitions).toBe(1);
  const settings = parseStoreSettings({
    hero_title: "Persisted title",
    accent: "#aabbcc",
  });
  await saveSettings(admin, settings, "draft");
  expect(records.get("draft").capabilities.publishable.status).toBe("DRAFT");
  expect((await readSettings(admin)).exists).toBe(false);
  await saveSettings(admin, settings, "published");
  expect(records.get("published").capabilities.publishable.status).toBe(
    "ACTIVE",
  );
  expect((await readSettings(admin)).settings).toEqual(settings);
});
test("provider rejection cannot be reported as settings saved", async () => {
  const admin = {
    graphql: async () =>
      Response.json({
        data: {
          metaobjectUpsert: {
            metaobject: null,
            userErrors: [{ message: "Permission denied" }],
          },
        },
      }),
  };
  await expect(
    saveSettings(admin, parseStoreSettings({}), "published"),
  ).rejects.toThrow("Permission denied");
});

test("failed staging write leaves the published record unchanged", async () => {
  const old = parseStoreSettings({ hero_title: "Old" });
  const next = parseStoreSettings({ hero_title: "New" });
  let published = old;
  const order: string[] = [];
  const admin = {
    graphql: async (
      _query: string,
      options?: { variables?: Record<string, any> },
    ) => {
      const variables = options!.variables!;
      const handle = variables.handle.handle;
      order.push(handle);
      if (handle === "draft")
        return Response.json({
          data: {
            metaobjectUpsert: {
              metaobject: null,
              userErrors: [{ message: "Draft failed" }],
            },
          },
        });
      if (handle === "published") published = next;
      return Response.json({
        data: { metaobjectUpsert: { metaobject: { id: "1" }, userErrors: [] } },
      });
    },
  };
  await expect(
    publishSettings(admin, { exists: true, settings: old }, next),
  ).rejects.toThrow("Draft failed");
  expect(published).toEqual(old);
  expect(order).toEqual(["previous", "draft"]);
});
