export const SETTINGS_QUERY = `#graphql
  query StorefrontSettings {
    metaobject(handle: {type: "agency_storefront_settings", handle: "main"}) {
      fields { key value }
    }
  }
`;

export function settingValue(settings: { fields: { key: string; value: string }[] } | null, key: string) {
  return settings?.fields.find((field) => field.key === key)?.value ?? "";
}
