import { gql, type StorefrontClient } from "@shopify/hydrogen";
import { createContext } from "react-router";
import {
  parseStoreSettings,
  readGraphqlData,
  type StoreSettings,
} from "@agency/commerce-core";
const SETTINGS_QUERY = gql(
  `query StoreSettings { metaobject(handle:{type:"agency_storefront_settings",handle:"published"}) { fields { key value } } }`,
);
export const settingsContext = createContext<StoreSettings>();
/** No application cache: publishing appears on the next page request. */
export async function loadStoreSettings(
  client: Pick<StorefrontClient, "graphql">,
) {
  const data = readGraphqlData(await client.graphql(SETTINGS_QUERY));
  if (!data.metaobject)
    throw new Error(
      "Publish storefront settings in Agency Admin before using this real storefront.",
    );
  return parseStoreSettings(
    Object.fromEntries(
      data.metaobject.fields.map((field) => [field.key, field.value ?? ""]),
    ),
  );
}
