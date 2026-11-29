/** Tier-neutral WhatsApp Cloud API messaging helpers: webhook parsing, message payloads, delivery status,
 * customer-service window, redaction and client runtime settings (STOP/START keywords). No chatbot logic.
 * Shared by the engine (inbox, campaigns, worker) and the one-time chatbot plugin, which re-exports these. */
const isPlainWhatsAppWorkflowObject = (x) =>
  x && typeof x === "object" && !Array.isArray(x);
const requireValidWhatsAppWorkflowCondition = (condition, message) => {
  if (!condition) throw new Error(message);
};
const countUnicodeCharacters = (x) => [...x].length;
// Matches WHATSAPP_RUNTIME_LIMITS.keyword_length in the chatbot runtime profile (whatsapp/2).
const WHATSAPP_KEYWORD_MAX_LENGTH = 40;
/** Opt-out words honoured when no published chatbot workflow supplies its own STOP keywords. */
export const DEFAULT_WHATSAPP_STOP_KEYWORDS = Object.freeze(["stop", "unsubscribe"]);
const WHATSAPP_WEEK_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const DEFAULT_WHATSAPP_RUNTIME_SETTINGS = Object.freeze({
  business_hours: null,
  session_timeout_minutes: 60,
  stop_confirmation: "",
  start_keywords: ["start"],
  order_lookup_enabled: false,
  store_name: "",
});
export const normalizeWhatsAppCommandWord = (w) =>
  String(w ?? "")
    .trim()
    .toLowerCase();
const isValidClockTime = (t) =>
  typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(t);
function isValidTimeZone(zone) {
  if (typeof zone !== "string" || !zone || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
/** Validate client-entered runtime settings; missing fields take profile defaults. */
export function normalizeWhatsAppRuntimeSettings(input = {}) {
  const s = { ...DEFAULT_WHATSAPP_RUNTIME_SETTINGS, ...(input ?? {}) };
  requireValidWhatsAppWorkflowCondition(
    s.business_hours === null ||
      (isPlainWhatsAppWorkflowObject(s.business_hours) &&
        isValidTimeZone(s.business_hours.timezone) &&
        isPlainWhatsAppWorkflowObject(s.business_hours.weekly) &&
        Object.entries(s.business_hours.weekly).every(
          ([day, ranges]) =>
            WHATSAPP_WEEK_DAYS.includes(day) &&
            Array.isArray(ranges) &&
            ranges.length <= 3 &&
            ranges.every(
              (r) =>
                Array.isArray(r) &&
                r.length === 2 &&
                isValidClockTime(r[0]) &&
                isValidClockTime(r[1]) &&
                r[0] < r[1],
            ),
        )),
    "Business hours need an IANA timezone and same-day HH:MM ranges",
  );
  requireValidWhatsAppWorkflowCondition(
    Number.isInteger(s.session_timeout_minutes) &&
      (s.session_timeout_minutes === 0 ||
        (s.session_timeout_minutes >= 5 && s.session_timeout_minutes <= 1380)),
    "Session timeout must be 0 (off) or 5–1380 minutes",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.stop_confirmation === "string" &&
      countUnicodeCharacters(s.stop_confirmation) <= 1024 &&
      !/[{}]/.test(s.stop_confirmation),
    "STOP confirmation must be plain text up to 1024 characters",
  );
  requireValidWhatsAppWorkflowCondition(
    Array.isArray(s.start_keywords) &&
      s.start_keywords.length >= 1 &&
      s.start_keywords.length <= 10 &&
      s.start_keywords.every(
        (w) =>
          typeof w === "string" &&
          w.trim() &&
          countUnicodeCharacters(w) <= WHATSAPP_KEYWORD_MAX_LENGTH,
      ),
    "Add 1–10 START keywords of up to 40 characters",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.order_lookup_enabled === "boolean",
    "Order lookup must be on or off",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.store_name === "string" && countUnicodeCharacters(s.store_name) <= 100,
    "Store name must be up to 100 characters",
  );
  return {
    business_hours: s.business_hours
      ? {
          timezone: s.business_hours.timezone,
          weekly: Object.fromEntries(
            WHATSAPP_WEEK_DAYS.filter((d) => s.business_hours.weekly[d]).map(
              (d) => [d, s.business_hours.weekly[d].map((r) => [r[0], r[1]])],
            ),
          ),
        }
      : null,
    session_timeout_minutes: s.session_timeout_minutes,
    stop_confirmation: s.stop_confirmation.trim(),
    start_keywords: s.start_keywords.map((w) => w.trim()),
    order_lookup_enabled: s.order_lookup_enabled,
    store_name: s.store_name.trim(),
  };
}
/** Keep only a safe first name from a provider profile name. */
export function sanitizeWhatsAppCustomerFirstName(name) {
  const first = String(name ?? "")
    .trim()
    .split(/\s+/u)[0]
    .replace(/[^\p{L}\p{M}'-]/gu, "");
  return [...first].slice(0, 40).join("");
}
export function redactSensitiveWhatsAppCustomerText(text) {
  return String(text ?? "")
    .slice(0, 4096)
    .replace(/\b\d{12,19}\b/g, "[redacted number]")
    .replace(
      /(password|passwd|otp|verification code|token)\s*[:=]\s*\S+/gi,
      "$1: [redacted]",
    );
}
export function canSendWhatsAppCustomerServiceReply(c, now = Date.now()) {
  return (
    !!c.lastCustomerAt &&
    c.lastCustomerAt <= now + 60_000 &&
    now - c.lastCustomerAt < 86_400_000 &&
    c.status !== "suppressed"
  );
}
export function buildWhatsAppCloudApiMessagePayload(
  message,
  recipient,
  token = "",
) {
  const target = /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(recipient)
    ? { recipient }
    : { to: recipient };
  requireValidWhatsAppWorkflowCondition(
    target.recipient || /^\d{5,20}$/.test(recipient),
    "Invalid WhatsApp recipient",
  );
  const base = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    ...target,
  };
  if (message.kind === "text")
    return {
      ...base,
      type: "text",
      text: { body: message.body, preview_url: false },
    };
  const choices = Object.entries(message.labels).map(([, title], index) => ({
    id: `${token}:${index}`,
    title,
  }));
  const action =
    message.kind === "buttons"
      ? { buttons: choices.map((reply) => ({ type: "reply", reply })) }
      : { button: message.list_button, sections: [{ rows: choices }] };
  return {
    ...base,
    type: "interactive",
    interactive: {
      type: message.kind === "buttons" ? "button" : "list",
      body: { text: message.body },
      action,
    },
  };
}
export function parseMetaWhatsAppWebhookEvents(
  input,
  wabaId,
  phoneId,
  now = Date.now(),
) {
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(input) &&
      input.object === "whatsapp_business_account" &&
      Array.isArray(input.entry),
    "Invalid WhatsApp webhook",
  );
  const result = [];
  for (const entry of input.entry) {
    requireValidWhatsAppWorkflowCondition(
      String(entry.id) === wabaId,
      "Webhook account mismatch",
    );
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value;
      requireValidWhatsAppWorkflowCondition(
        value?.messaging_product === "whatsapp" &&
          String(value.metadata?.phone_number_id) === phoneId,
        "Webhook phone mismatch",
      );
      for (const m of value.messages ?? []) {
        const contact =
          m.from_user_id ||
          value.contacts?.find((c) => c.wa_id === m.from)?.user_id ||
          m.from;
        requireValidWhatsAppWorkflowCondition(
          typeof contact === "string" &&
            (/^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(contact) ||
              /^\d{5,20}$/.test(contact)) &&
            typeof m.id === "string" &&
            m.id.length <= 300,
          "Invalid message identity",
        );
        const timestamp = Number(m.timestamp) * 1000;
        requireValidWhatsAppWorkflowCondition(
          Number.isSafeInteger(timestamp) &&
            timestamp > 0 &&
            timestamp <= now + 300_000,
          "Invalid message timestamp",
        );
        const choice =
          m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id;
        result.push({
          kind: "inbound",
          id: m.id,
          account: `${wabaId}:${phoneId}`,
          contact,
          phone: m.from ?? "",
          userId: m.from_user_id ?? "",
          timestamp,
          event: {
            kind: choice
              ? "choice"
              : m.type === "button"
                ? "template_reply"
                : m.type === "text"
                  ? "text"
                  : "unsupported",
            choice: typeof choice === "string" ? choice.slice(0, 200) : "",
            text: redactSensitiveWhatsAppCustomerText(
              m.text?.body ??
                m.button?.text ??
                m[m.type]?.caption ??
                `[${m.type}]`,
            ),
            metadata: {
              providerType: String(m.type || "").slice(0, 40),
              mediaId: String(m[m.type]?.id || "").slice(0, 200),
              fileName: redactSensitiveWhatsAppCustomerText(
                m[m.type]?.filename || "",
              ),
              templateButtonPayload: String(m.button?.payload || "").slice(
                0,
                200,
              ),
            },
            context: m.context?.id ?? "",
            contact,
            timestamp,
            profileName: sanitizeWhatsAppCustomerFirstName(
              value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ??
                value.contacts?.find((c) => c.user_id === contact)?.profile
                  ?.name ??
                "",
            ),
          },
        });
      }
      for (const s of value.statuses ?? []) {
        if (
          !["sent", "delivered", "read", "failed"].includes(s.status) ||
          typeof s.id !== "string"
        )
          continue;
        const timestamp = Number(s.timestamp) * 1000;
        if (!Number.isSafeInteger(timestamp)) continue;
        result.push({
          kind: "status",
          id: `${s.id}:${s.status}:${s.timestamp}`,
          providerId: s.id,
          status: s.status,
          timestamp,
          errorCode: s.errors?.[0]?.code ?? null,
        });
      }
    }
  }
  requireValidWhatsAppWorkflowCondition(
    result.length <= 1000,
    "Webhook batch is too large",
  );
  return result;
}
export function resolveWhatsAppMessageDeliveryStatus(current, incoming) {
  const ranks = {
    queued: 0,
    sending: 1,
    accepted: 2,
    sent: 3,
    failed: 3,
    delivered: 4,
    read: 5,
    held: 1,
    cancelled: 6,
  };
  if (current === "cancelled") return current;
  if (
    incoming === "failed" &&
    ["queued", "sending", "accepted", "sent"].includes(current)
  )
    return "failed";
  return (ranks[incoming] ?? -1) > (ranks[current] ?? -1) ? incoming : current;
}
/** True when the customer's text is exactly one of the keywords (trimmed, case-insensitive). */
export function matchesWhatsAppKeyword(keywords, text) {
  const word = normalizeWhatsAppCommandWord(text);
  return !!word && (keywords ?? []).some((w) => normalizeWhatsAppCommandWord(w) === word);
}
