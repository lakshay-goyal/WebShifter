/** Verify a WhatsApp customer's order by number plus the phone or email on the order (runtime profile whatsapp/2 order_status). */
// Needs the read_orders access scope (and protected customer data access for email/phone fields).
export type WhatsAppOrderStatusLookupRequest = {
  order_number?: string;
  email?: string;
  phone: string;
};
export type WhatsAppOrderStatusLookupResult = {
  outcome: "found" | "not_found" | "error";
  values?: Record<string, string>;
};
export type ShopifyAdminGraphqlClient = (
  query: string,
  variables: Record<string, unknown>,
) => Promise<{ data?: unknown; errors?: unknown[] }>;

export const READ_WHATSAPP_ORDER_STATUS_QUERY = `#graphql
query WhatsAppOrderStatus($query: String!) {
  orders(first: 5, query: $query) {
    nodes {
      name
      email
      phone
      cancelledAt
      displayFinancialStatus
      displayFulfillmentStatus
      statusPageUrl
      customer {
        defaultEmailAddress { emailAddress }
        defaultPhoneNumber { phoneNumber }
      }
      billingAddress { phone }
      shippingAddress { phone }
      fulfillments(first: 5) { trackingInfo(first: 1) { url } }
    }
  }
}`;
type ShopifyWhatsAppOrderNode = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  cancelledAt?: string | null;
  displayFinancialStatus?: string | null;
  displayFulfillmentStatus?: string | null;
  statusPageUrl?: string | null;
  customer?: {
    defaultEmailAddress?: { emailAddress?: string | null } | null;
    defaultPhoneNumber?: { phoneNumber?: string | null } | null;
  } | null;
  billingAddress?: { phone?: string | null } | null;
  shippingAddress?: { phone?: string | null } | null;
  fulfillments?: { trackingInfo?: { url?: string | null }[] }[];
};
const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");
/** Phone numbers match on their last 10 digits (at least 7), ignoring formatting and country prefixes. */
export function whatsAppPhoneNumbersMatch(a: unknown, b: unknown) {
  const x = digits(a),
    y = digits(b);
  if (x.length < 7 || y.length < 7) return false;
  return x.slice(-10) === y.slice(-10);
}
const humanizeShopifyEnum = (value: unknown) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/_/g, " ")
    .trim();
export function normalizeWhatsAppOrderNumber(value: unknown) {
  const number = String(value ?? "")
    .trim()
    .replace(/^#/, "");
  return /^[A-Za-z0-9_-]{1,40}$/.test(number) ? number : "";
}
/** Pure verification step, shared by tests: pick the order owned by this phone or email. */
export function selectVerifiedWhatsAppOrder(
  orders: ShopifyWhatsAppOrderNode[],
  request: WhatsAppOrderStatusLookupRequest,
): WhatsAppOrderStatusLookupResult {
  const number = normalizeWhatsAppOrderNumber(request.order_number);
  const email = String(request.email ?? "")
    .trim()
    .toLowerCase();
  const order = orders.find((o) => {
    if (normalizeWhatsAppOrderNumber(o.name) !== number) return false;
    const phones = [
      o.phone,
      o.customer?.defaultPhoneNumber?.phoneNumber,
      o.billingAddress?.phone,
      o.shippingAddress?.phone,
    ];
    const emails = [o.email, o.customer?.defaultEmailAddress?.emailAddress]
      .filter(Boolean)
      .map((e) => String(e).trim().toLowerCase());
    return (
      phones.some((p) => whatsAppPhoneNumbersMatch(p, request.phone)) ||
      (!!email && emails.includes(email))
    );
  });
  if (!order) return { outcome: "not_found" };
  const tracking =
    order.fulfillments
      ?.flatMap((f) => f.trackingInfo ?? [])
      .find((t) => t.url && /^https:\/\//.test(t.url))?.url ??
    order.statusPageUrl ??
    "";
  return {
    outcome: "found",
    values: {
      "order.number": String(order.name ?? `#${number}`),
      "order.status": order.cancelledAt
        ? "cancelled"
        : humanizeShopifyEnum(order.displayFinancialStatus),
      "order.fulfillment_status": humanizeShopifyEnum(
        order.displayFulfillmentStatus,
      ),
      "order.tracking_url": tracking,
    },
  };
}
export async function lookupShopifyOrderStatusForWhatsApp(
  graphql: ShopifyAdminGraphqlClient,
  request: WhatsAppOrderStatusLookupRequest,
): Promise<WhatsAppOrderStatusLookupResult> {
  const number = normalizeWhatsAppOrderNumber(request.order_number);
  if (!number) return { outcome: "not_found" };
  try {
    const result = await graphql(READ_WHATSAPP_ORDER_STATUS_QUERY, {
      query: `name:"#${number}"`,
    });
    if (result.errors?.length) return { outcome: "error" };
    const nodes =
      (result.data as { orders?: { nodes?: ShopifyWhatsAppOrderNode[] } })
        ?.orders?.nodes ?? [];
    return selectVerifiedWhatsAppOrder(nodes, request);
  } catch {
    return { outcome: "error" };
  }
}
/** Offline Admin API client for webhook-time lookups (no merchant browser session). */
export async function createShopifyOfflineAdminGraphqlClient(
  shop: string,
): Promise<ShopifyAdminGraphqlClient> {
  const { unauthenticated } = await import("../../shopify.server");
  const { admin } = await unauthenticated.admin(shop);
  return async (query, variables) => {
    const response = await admin.graphql(query, { variables });
    if (!response.ok) return { errors: [`HTTP ${response.status}`] };
    return (await response.json()) as { data?: unknown; errors?: unknown[] };
  };
}
