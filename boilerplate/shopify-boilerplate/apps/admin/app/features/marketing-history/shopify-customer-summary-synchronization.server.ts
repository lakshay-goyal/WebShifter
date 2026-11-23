/** Build aggregate customer engagement summaries, save them into Shopify and verify mutation readback. */
import { isDeepStrictEqual } from "node:util";
import { unauthenticated } from "../../shopify.server";
import db from "../../db.server";
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
export const SAVE_SHOPIFY_CUSTOMER_MARKETING_SUMMARY_MUTATION = `#graphql
mutation MarketingSummary($metafields:[MetafieldsSetInput!]!){metafieldsSet(metafields:$metafields){metafields{id} userErrors{field message code}}}`;
export const READ_SHOPIFY_CUSTOMER_MARKETING_SUMMARY_QUERY = `#graphql
query MarketingSummaryRead($id:ID!){customer(id:$id){id marketingSummary:metafield(key:"marketing_summary"){jsonValue}}}`;
export async function buildShopifyCustomerMarketingSummary(
  shop: string,
  customerId: string,
) {
  const email = await db.$queryRaw<
    {
      total: bigint;
      opened: bigint;
      clicked: bigint;
      lastSent: number | null;
    }[]
  >`SELECT COUNT(*) total,
    SUM(CASE WHEN json_extract(payload,'$.firstOpenedAt') IS NOT NULL THEN 1 ELSE 0 END) opened,
    SUM(CASE WHEN json_extract(payload,'$.clicks')>0 THEN 1 ELSE 0 END) clicked,
    MAX(json_extract(payload,'$.sentAt')) lastSent FROM MarketingRecord WHERE shop=${shop} AND kind='email' AND parent=${customerId}`;
  const whatsapp = await db.$queryRaw<
    { contacts: bigint; lastInteraction: number | null }[]
  >`SELECT COUNT(*) contacts,MAX(json_extract(payload,'$.lastCustomerAt')) lastInteraction FROM WhatsAppRecord WHERE shop=${shop} AND kind='conversation'
    AND id IN (SELECT id FROM MarketingRecord WHERE shop=${shop} AND kind='link' AND parent=${customerId})`;
  return {
    schema: "agency-marketing-summary/v1",
    updatedAt: new Date().toISOString(),
    email: {
      messages: Number(email[0]?.total || 0),
      observedOpenedMessages: Number(email[0]?.opened || 0),
      observedClickedMessages: Number(email[0]?.clicked || 0),
      lastSentAt: email[0]?.lastSent ? Number(email[0].lastSent) : null,
    },
    whatsapp: {
      linkedContacts: Number(whatsapp[0]?.contacts || 0),
      lastInteractionAt: whatsapp[0]?.lastInteraction
        ? Number(whatsapp[0].lastInteraction)
        : null,
    },
    readingDuration: null,
  };
}
export async function saveAndVerifyShopifyCustomerMarketingSummary(
  shop: string,
  customerId: string,
  admin?: { graphql: (query: string, options?: any) => Promise<Response> },
) {
  const client = admin || (await unauthenticated.admin(shop)).admin;
  const store = new MarketingHistoryRecordRepository(shop),
    pending = await store.findRecordById(`native:${customerId}`);
  const summary = await buildShopifyCustomerMarketingSummary(shop, customerId);
  const response = await client.graphql(
    SAVE_SHOPIFY_CUSTOMER_MARKETING_SUMMARY_MUTATION,
    {
      variables: {
        metafields: [
          {
            ownerId: customerId,
            key: "marketing_summary",
            type: "json",
            value: JSON.stringify(summary),
          },
        ],
      },
    },
  );
  const body = await response.json();
  if (
    !response.ok ||
    body.errors?.length ||
    body.data?.metafieldsSet?.userErrors?.length ||
    !body.data?.metafieldsSet?.metafields?.[0]?.id
  )
    throw Error(
      "Customer summary could not be saved; check write_customers and the deployed metafield definition",
    );
  const readback = await client.graphql(
    READ_SHOPIFY_CUSTOMER_MARKETING_SUMMARY_QUERY,
    {
      variables: { id: customerId },
    },
  );
  const saved = await readback.json();
  if (
    !readback.ok ||
    saved.errors?.length ||
    !isDeepStrictEqual(
      saved.data?.customer?.marketingSummary?.jsonValue,
      summary,
    )
  )
    throw Error("Shopify customer summary readback did not match");
  await store.runInDatabaseTransaction(async (tx) => {
    if (
      JSON.stringify(await tx.findRecordById(`native:${customerId}`)) ===
      JSON.stringify(pending)
    )
      await tx.saveRecord(`native:${customerId}`, "native-sync", customerId, {
        syncedAt: Date.now(),
        status: "synced",
      });
  });
  return summary;
}
