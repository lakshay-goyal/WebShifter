/**
 * Tier-neutral contract for verified email automation events: the event shape, the storefront/server event lists
 * and the authenticity check the signed storefront route applies in every tier. Native (one-time) enrollment and
 * premium capture both consume events that passed `isAuthenticatedEmailAutomationEvent`.
 */
export type EmailEventLineItem = Record<string, string>;
export type AuthenticatedEmailAutomationEvent = {
  shop: string;
  customerId: string;
  event: string;
  subject: string;
  timestamp: number;
  values?: Record<string, string | EmailEventLineItem[]>;
};
/** Events a signed storefront bridge may send. Server sources (webhooks, daily scans) use the trusted entry point. */
export const STOREFRONT_EMAIL_EVENTS = [
  "customer.login",
  "customer.created",
  "customer.subscribed",
  "cart.updated",
  "checkout.started",
  "order.placed",
  "product.viewed",
];
/** Events accepted from trusted server sources (webhooks and derivation scans). */
export const SERVER_EMAIL_EVENTS = [
  ...STOREFRONT_EMAIL_EVENTS,
  "fulfillment.shipped",
  "customer.inactive",
  "customer.unengaged",
  "customer.birthday",
  "inventory.back_in_stock",
];
/** Fields a line item may carry (also the loop item fields of the native template renderer). */
export const EMAIL_LOOP_ITEM_FIELDS = [
  "title",
  "variant_title",
  "quantity",
  "price",
  "image_url",
  "url",
];

const variablePath = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/;
const forbiddenSegments = new Set(["__proto__", "constructor", "prototype"]);
export function isSafeEmailTemplateVariablePath(value: string): boolean {
  return (
    variablePath.test(value) &&
    !value.split(".").some((part) => forbiddenSegments.has(part))
  );
}

const CUSTOMER_GID = /^gid:\/\/shopify\/Customer\/\d+$/;
const MAX_LINE_ITEMS = 50;

function isEmailEventLineItemList(value: unknown): value is EmailEventLineItem[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LINE_ITEMS &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        Object.entries(item).every(
          ([key, v]) =>
            EMAIL_LOOP_ITEM_FIELDS.includes(key) &&
            typeof v === "string" &&
            v.length <= 2000,
        ),
    )
  );
}
function hasValidEmailEventValues(
  values: unknown,
  scope: string,
  maxKeys: number,
): boolean {
  return (
    !!values &&
    typeof values === "object" &&
    !Array.isArray(values) &&
    Object.keys(values).length <= maxKeys &&
    Object.entries(values).every(
      ([key, value]) =>
        isSafeEmailTemplateVariablePath(key) &&
        key.startsWith(`${scope}.`) &&
        (key === `${scope}.line_items`
          ? isEmailEventLineItemList(value)
          : typeof value === "string" && value.length <= 2000),
    )
  );
}
/** Shape check for any event against an allowed event list (no freshness check). */
export function isWellFormedEmailEvent(
  input: unknown,
  allowed: string[],
): input is AuthenticatedEmailAutomationEvent {
  if (!input || typeof input !== "object") return false;
  const p = input as AuthenticatedEmailAutomationEvent;
  if (
    typeof p.shop !== "string" ||
    !CUSTOMER_GID.test(p.customerId) ||
    !Number.isSafeInteger(p.timestamp) ||
    !allowed.includes(p.event) ||
    typeof p.subject !== "string" ||
    !/^[a-zA-Z0-9:_-]{1,200}$/.test(p.subject)
  )
    return false;
  const customerNumber = p.customerId.split("/").pop();
  if (
    ["customer.login", "customer.created", "customer.subscribed"].includes(
      p.event,
    ) &&
    p.subject !== `customer:${customerNumber}`
  )
    return false;
  if (
    ["customer.inactive", "customer.unengaged", "customer.birthday"].includes(
      p.event,
    ) &&
    !p.subject.startsWith(`customer:${customerNumber}:`)
  )
    return false;
  if (!p.values) return true;
  const scope = p.event.split(".")[0];
  return hasValidEmailEventValues(p.values, scope, 40);
}
/** A signed storefront event bound to the verified shop and at most five minutes old. */
export function isAuthenticatedEmailAutomationEvent(
  input: unknown,
  shop: string,
  now = Date.now(),
): input is AuthenticatedEmailAutomationEvent {
  return (
    isWellFormedEmailEvent(input, STOREFRONT_EMAIL_EVENTS) &&
    input.shop === shop &&
    Math.abs(now - input.timestamp) <= 300_000
  );
}
