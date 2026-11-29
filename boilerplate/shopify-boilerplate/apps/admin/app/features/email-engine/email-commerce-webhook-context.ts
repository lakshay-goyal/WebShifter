/** Tier-neutral shape of an HMAC-verified Shopify webhook handed to optional email plugin hooks. */
export type EmailWebhookAdminGraphql = (
  query: string,
  options?: { variables?: Record<string, unknown> },
) => Promise<Response>;
export type ShopifyWebhookContext = {
  shop: string;
  topic: string;
  webhookId: string;
  payload: unknown;
  admin?: { graphql: EmailWebhookAdminGraphql };
};
