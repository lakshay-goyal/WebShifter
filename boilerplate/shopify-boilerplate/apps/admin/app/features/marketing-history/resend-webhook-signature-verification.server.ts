/** Verify raw Resend webhook signatures, timestamps and payload size before event processing. */
import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyResendWebhookSignatureAndTimestamp(
  raw: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("svix-id") || "",
    stamp = headers.get("svix-timestamp") || "";
  if (
    Buffer.byteLength(raw) > 1_000_000 ||
    !/^[\w-]{1,200}$/.test(id) ||
    !/^\d{10}$/.test(stamp) ||
    Math.abs(now - Number(stamp) * 1000) > 300_000 ||
    !/^whsec_[A-Za-z0-9+/=]+$/.test(secret)
  )
    return false;
  const key = Buffer.from(secret.slice(6), "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key)
    .update(`${id}.${stamp}.${raw}`)
    .digest();
  return (headers.get("svix-signature") || "").split(/\s+/).some((s) => {
    if (!s.startsWith("v1,")) return false;
    const value = Buffer.from(s.slice(3), "base64");
    return value.length === expected.length && timingSafeEqual(value, expected);
  });
}
