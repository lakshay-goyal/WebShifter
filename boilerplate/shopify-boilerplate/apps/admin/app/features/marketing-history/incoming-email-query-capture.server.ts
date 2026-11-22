/** Capture incoming email metadata and retrieve a bounded pending message body from Resend. */
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
import { hashMarketingRecordIdentifier } from "./marketing-record-identifier-hashing.server";
export async function recordIncomingEmailQueryMetadata(
  store: MarketingHistoryRecordRepository,
  input: any,
) {
  if (input.type !== "email.received") return false;
  const d = input.data,
    at = Date.parse(input.created_at);
  if (
    !d ||
    typeof d.email_id !== "string" ||
    !/^[A-Za-z0-9-]{1,200}$/.test(d.email_id) ||
    !Number.isFinite(at)
  )
    throw Error("Invalid email event");
  if (
    await store.findRecordById(
      `erased-incoming:${hashMarketingRecordIdentifier(d.email_id)}`,
    )
  )
    return true;
  await store.insertRecordIfMissing(
    `incoming:${hashMarketingRecordIdentifier(d.email_id)}`,
    "incoming",
    "",
    {
      id: d.email_id,
      from: String(d.from || "").slice(0, 320),
      to: Array.isArray(d.to)
        ? d.to.slice(0, 50).map((s: any) => String(s).slice(0, 320))
        : [],
      subject: String(d.subject || "").slice(0, 1000),
      at,
      receivedAt: Date.now(),
      status: "pending",
      attempts: 0,
      text: "",
      attachments: [],
      senderVerified: false,
    },
  );
  return true;
}
export async function retrieveNextPendingIncomingEmailBody(
  store: MarketingHistoryRecordRepository,
  key: string,
  fetcher = fetch,
) {
  if (!key) return;
  const rows = await store.database.$queryRaw<
    { id: string; parent: string; payload: string }[]
  >`SELECT id,parent,payload FROM MarketingRecord WHERE shop=${store.shop} AND kind='incoming' AND json_extract(payload,'$.status')='pending' ORDER BY updatedAt ASC LIMIT 1`;
  for (const raw of rows) {
    const row = { ...raw, value: JSON.parse(raw.payload) };
    const m = row.value;
    if (m.status !== "pending" || m.attempts >= 5) continue;
    try {
      const response = await fetcher(
        `https://api.resend.com/emails/receiving/${encodeURIComponent(m.id)}`,
        {
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) throw Error("Receiving API unavailable");
      const result = (await response.json()) as any;
      const current = await store.findRecordById<any>(row.id);
      if (!current) continue;
      await store.saveRecord(
        row.id,
        "incoming",
        current.customerId || row.parent,
        {
          ...current,
          status: "received",
          text: String(result.text || "").slice(0, 1000000),
          html: String(result.html || "").slice(0, 1000000),
          bodyTruncated:
            String(result.text || "").length > 1000000 ||
            String(result.html || "").length > 1000000,
          attachments: Array.isArray(result.attachments)
            ? result.attachments.map((a: any) => ({
                filename: String(a.filename || "").slice(0, 300),
                content_type: String(a.content_type || "").slice(0, 100),
              }))
            : [],
        },
      );
    } catch {
      const current = await store.findRecordById<any>(row.id);
      if (current)
        await store.saveRecord(
          row.id,
          "incoming",
          current.customerId || row.parent,
          {
            ...current,
            attempts: m.attempts + 1,
            status: m.attempts + 1 >= 5 ? "held" : "pending",
          },
        );
    }
    break; // A bounded external lookup per worker invocation.
  }
}
