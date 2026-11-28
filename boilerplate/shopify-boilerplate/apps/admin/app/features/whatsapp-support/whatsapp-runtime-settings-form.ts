/** Convert the client's WhatsApp runtime settings form to and from the stored settings shape. */
import {
  normalizeWhatsAppRuntimeSettings,
  type WhatsAppRuntimeSettings,
} from "./whatsapp-chatbot-workflow-engine.mjs";

export const WHATSAPP_SETTINGS_WEEK_DAYS = [
  ["mon", "Monday"],
  ["tue", "Tuesday"],
  ["wed", "Wednesday"],
  ["thu", "Thursday"],
  ["fri", "Friday"],
  ["sat", "Saturday"],
  ["sun", "Sunday"],
] as const;
type Day = (typeof WHATSAPP_SETTINGS_WEEK_DAYS)[number][0];

/** "09:00-13:00, 14:00-18:00" → [["09:00","13:00"],["14:00","18:00"]]; blank = closed. */
export function parseWhatsAppBusinessHoursRanges(text: string) {
  const ranges = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/);
      if (!match) throw new Error(`Use HH:MM-HH:MM business hours, not "${part}"`);
      return [match[1].padStart(5, "0"), match[2].padStart(5, "0")] as [
        string,
        string,
      ];
    });
  return ranges;
}
export function formatWhatsAppBusinessHoursRanges(ranges?: [string, string][]) {
  return (ranges ?? []).map(([a, b]) => `${a}-${b}`).join(", ");
}
type FormLike = { get(name: string): FormDataEntryValue | null };
export function parseWhatsAppRuntimeSettingsForm(
  form: FormLike,
): WhatsAppRuntimeSettings {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const weekly: Partial<Record<Day, [string, string][]>> = {};
  for (const [day] of WHATSAPP_SETTINGS_WEEK_DAYS) {
    const ranges = parseWhatsAppBusinessHoursRanges(value(`hours_${day}`));
    if (ranges.length) weekly[day] = ranges;
  }
  return normalizeWhatsAppRuntimeSettings({
    business_hours:
      form.get("alwaysOpen") === "yes"
        ? null
        : { timezone: value("timezone"), weekly },
    session_timeout_minutes: Number(value("sessionTimeoutMinutes") || "0"),
    stop_confirmation: value("stopConfirmation"),
    start_keywords: value("startKeywords")
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean),
    order_lookup_enabled: form.get("orderLookupEnabled") === "yes",
    store_name: value("storeName"),
  });
}
