/** Parse email engagement events, apply observed status changes and calculate open timing without inventing reading duration. */
import type {
  RecordedEmailMessage,
  EmailEngagementProviderEvent,
} from "./email-message-and-engagement-types";
export function parseResendEmailEngagementEvent(
  input: any,
  id: string,
  now = Date.now(),
): EmailEngagementProviderEvent | null {
  const supported = [
    "sent",
    "delivered",
    "delivery_delayed",
    "opened",
    "clicked",
    "bounced",
    "complained",
    "failed",
    "suppressed",
  ];
  if (
    !input ||
    !supported.includes(String(input.type).replace(/^email\./, "")) ||
    !/^email\./.test(input.type)
  )
    return null;
  const providerId = input.data?.email_id,
    at = Date.parse(
      input.type === "email.clicked"
        ? input.data?.click?.timestamp || input.created_at
        : input.created_at,
    );
  if (
    typeof providerId !== "string" ||
    providerId.length > 200 ||
    !providerId ||
    !Number.isFinite(at) ||
    at > now + 300_000
  )
    throw Error("Invalid email event");
  const link = String(input.data?.click?.link || "").slice(0, 2000);
  const tags = input.data?.tags;
  const messageId = Array.isArray(tags)
    ? tags.find((t: any) => t.name === "agency_message")?.value
    : tags?.agency_message;
  return {
    id,
    providerId,
    type: input.type.slice(6),
    at,
    receivedAt: now,
    link: /^https?:\/\//.test(link) ? link : "",
    messageId:
      typeof messageId === "string" && /^[a-f0-9]{64}$/.test(messageId)
        ? messageId
        : "",
  };
}
export function applyEngagementEventToEmailHistory(
  message: RecordedEmailMessage,
  event: EmailEngagementProviderEvent,
) {
  const m = { ...message };
  if (event.type === "sent")
    m.sentAt = Math.min(m.sentAt ?? event.at, event.at);
  if (event.type === "delivered")
    m.deliveredAt = Math.min(m.deliveredAt ?? event.at, event.at);
  if (event.type === "opened") {
    m.opens++;
    m.firstOpenedAt = Math.min(m.firstOpenedAt ?? event.at, event.at);
    m.lastOpenedAt = Math.max(m.lastOpenedAt ?? event.at, event.at);
  }
  if (event.type === "clicked") {
    m.clicks++;
    m.lastClickedAt = Math.max(m.lastClickedAt ?? event.at, event.at);
  }
  if (event.type === "bounced") m.bounced = true;
  if (event.type === "complained") m.complained = true;
  const rank: Record<string, number> = {
    submitting: 0,
    accepted: 1,
    sent: 2,
    delivery_delayed: 2,
    failed: 3,
    suppressed: 3,
    delivered: 4,
    opened: 5,
    clicked: 6,
    bounced: 7,
    complained: 8,
  };
  if ((rank[event.type] ?? 0) > (rank[m.status] ?? 0)) m.status = event.type;
  return m;
}
export function calculateObservedEmailEngagementTimes(
  m: RecordedEmailMessage,
  now = Date.now(),
) {
  return {
    firstObservedOpenSeconds:
      m.firstOpenedAt !== null && m.sentAt !== null
        ? Math.max(0, (m.firstOpenedAt - m.sentAt) / 1000)
        : null,
    noObservedOpenSeconds:
      m.firstOpenedAt === null && m.sentAt !== null
        ? Math.max(0, (now - m.sentAt) / 1000)
        : null,
    readingDurationSeconds: null,
    readingDurationStatus: "Unavailable in ordinary email clients",
  };
}
