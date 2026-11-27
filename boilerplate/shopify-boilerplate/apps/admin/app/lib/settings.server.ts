import {
  parseStoreSettings,
  SETTINGS_TYPE,
  SETTINGS_FIELDS,
  readGraphqlData,
  readMutationPayload,
  type StoreSettings,
} from "@agency/commerce-core";
type Admin = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};
export const READ_SETTINGS = `#graphql
query Settings($handle: MetaobjectHandleInput!) { metaobjectByHandle(handle:$handle) { id updatedAt fields { key value } } }`;
export const DEFINITION_QUERY = `#graphql
query SettingsDefinition($type:String!) { metaobjectDefinitionByType(type:$type) { id fieldDefinitions { key } } }`;
export const UPDATE_DEFINITION = `#graphql
mutation SettingsDefinitionUpdate($id:ID!, $definition:MetaobjectDefinitionUpdateInput!) { metaobjectDefinitionUpdate(id:$id,definition:$definition) { metaobjectDefinition { id } userErrors { message field code } } }`;
export const CREATE_DEFINITION = `#graphql
mutation SettingsDefinitionCreate($definition:MetaobjectDefinitionCreateInput!) { metaobjectDefinitionCreate(definition:$definition) { metaobjectDefinition { id } userErrors { message field code } } }`;
export const SAVE_SETTINGS = `#graphql
mutation SettingsSave($handle:MetaobjectHandleInput!, $metaobject:MetaobjectUpsertInput!) { metaobjectUpsert(handle:$handle,metaobject:$metaobject) { metaobject { id } userErrors { message field code } } }`;
export function requireSettingsOwner(session: {
  isOnline: boolean;
  onlineAccessInfo?: { associated_user: { account_owner: boolean } };
}) {
  if (
    !session.isOnline ||
    !session.onlineAccessInfo?.associated_user.account_owner
  )
    throw new Response("Store owner access required", { status: 403 });
}
export async function readSettings(admin: Admin, handle = "published") {
  const body = readGraphqlData(
    await (
      await admin.graphql(READ_SETTINGS, {
        variables: { handle: { type: SETTINGS_TYPE, handle } },
      })
    ).json(),
  ) as {
    metaobjectByHandle: {
      updatedAt: string;
      fields: { key: string; value: string }[];
    } | null;
  };
  return {
    settings: parseStoreSettings(
      Object.fromEntries(
        body.metaobjectByHandle?.fields.map((f) => [f.key, f.value]) ?? [],
      ),
    ),
    revision: body.metaobjectByHandle?.updatedAt ?? "",
    exists: !!body.metaobjectByHandle,
  };
}
function fieldDefinition(key: string) {
  return {
    key,
    name: key.replaceAll("_", " "),
    type:
      key === "hero_description"
        ? "multi_line_text_field"
        : "single_line_text_field",
  };
}
export async function ensureDefinition(admin: Admin) {
  const data = readGraphqlData(
    await (
      await admin.graphql(DEFINITION_QUERY, {
        variables: { type: SETTINGS_TYPE },
      })
    ).json(),
  ) as {
    metaobjectDefinitionByType: {
      id: string;
      fieldDefinitions?: { key: string }[];
    } | null;
  };
  const existing = data.metaobjectDefinitionByType;
  if (existing) {
    // Additive migration: stores created before a field existed (for example
    // font_display/font_body replacing the retired `font`) gain the new field.
    // Retired fields are left in place so earlier records still read back.
    const present = new Set(existing.fieldDefinitions?.map((f) => f.key) ?? []);
    const missing = SETTINGS_FIELDS.filter((key) => !present.has(key));
    if (!missing.length) return;
    readMutationPayload(
      await (
        await admin.graphql(UPDATE_DEFINITION, {
          variables: {
            id: existing.id,
            definition: {
              fieldDefinitions: missing.map((key) => ({
                create: fieldDefinition(key),
              })),
            },
          },
        })
      ).json(),
      "metaobjectDefinitionUpdate",
    );
    return;
  }
  // Merchant-owned because the independent Hydrogen/native channel apps must read
  // the same public definition. No app-specific namespace is assumed by consumers.
  const definition = {
    name: "Storefront settings",
    type: SETTINGS_TYPE,
    access: { storefront: "PUBLIC_READ" },
    capabilities: { publishable: { enabled: true } },
    fieldDefinitions: SETTINGS_FIELDS.map(fieldDefinition),
  };
  readMutationPayload(
    await (
      await admin.graphql(CREATE_DEFINITION, { variables: { definition } })
    ).json(),
    "metaobjectDefinitionCreate",
  );
}
export async function saveSettings(
  admin: Admin,
  settings: StoreSettings,
  handle: string,
) {
  const fields = Object.entries(parseStoreSettings(settings)).map(
    ([key, value]) => ({ key, value }),
  );
  const result = readMutationPayload(
    await (
      await admin.graphql(SAVE_SETTINGS, {
        variables: {
          handle: { type: SETTINGS_TYPE, handle },
          metaobject: {
            fields,
            capabilities: {
              publishable: {
                status: handle === "published" ? "ACTIVE" : "DRAFT",
              },
            },
          },
        },
      })
    ).json(),
    "metaobjectUpsert",
  );
  if (!("metaobject" in result) || !result.metaobject)
    throw new Error("Settings were not saved");
}

/** Stage history/draft first; only the final successful write changes public data. */
export async function publishSettings(
  admin: Admin,
  current: { exists: boolean; settings: StoreSettings },
  settings: StoreSettings,
) {
  if (current.exists) await saveSettings(admin, current.settings, "previous");
  await saveSettings(admin, settings, "draft");
  await saveSettings(admin, settings, "published");
}
