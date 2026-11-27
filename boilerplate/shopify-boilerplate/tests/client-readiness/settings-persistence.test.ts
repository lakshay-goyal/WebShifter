import { expect, test } from "bun:test";
import {
  ensureDefinition,
  publishSettings,
  readSettings,
  saveSettings,
  requireSettingsOwner,
} from "../../apps/admin/app/lib/settings.server";
import {
  parseStoreSettings,
  SETTINGS_FIELDS,
} from "../../packages/commerce-core/src/settings";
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
            metaobjectDefinitionByType: definitions
              ? { id: "1", fieldDefinitions: SETTINGS_FIELDS.map((key) => ({ key })) }
              : null,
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
test("existing definitions gain new fields and legacy font records still read", async () => {
  const created: string[] = [];
  const admin = {
    graphql: async (query: string, options?: { variables?: Record<string, any> }) => {
      if (query.includes("query SettingsDefinition"))
        return Response.json({
          data: {
            metaobjectDefinitionByType: {
              id: "gid://shopify/MetaobjectDefinition/1",
              fieldDefinitions: SETTINGS_FIELDS.filter(
                (key) => !key.startsWith("font_"),
              ).map((key) => ({ key })).concat([{ key: "font" }]),
            },
          },
        });
      if (query.includes("mutation SettingsDefinitionUpdate")) {
        for (const field of options!.variables!.definition.fieldDefinitions)
          created.push(field.create.key);
        return Response.json({
          data: {
            metaobjectDefinitionUpdate: {
              metaobjectDefinition: { id: "1" },
              userErrors: [],
            },
          },
        });
      }
      return Response.json({
        data: {
          metaobjectByHandle: {
            updatedAt: "now",
            fields: [{ key: "font", value: "serif" }],
          },
        },
      });
    },
  };
  await ensureDefinition(admin);
  expect(created.sort()).toEqual(["font_body", "font_display"]);
  const legacy = await readSettings(admin);
  expect(legacy.settings.font_display).toBe("system-serif");
  expect("font" in legacy.settings).toBe(false);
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
