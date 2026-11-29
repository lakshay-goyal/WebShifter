/** Validate sender identity, postal address, reply-to settings and recovery inactivity limits. */
export type EmailSenderAndDeliverySettings = {
  storeName: string;
  storeUrl: string;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  postalAddress: string;
  preferencesUrl: string;
  inactivitySeconds: number;
  /** IANA store timezone for quiet hours, date formatting and daily derivations. */
  timezone: string;
  /** Global marketing cap: at most globalCapCount commercial emails per globalCapDays days; 0 disables. */
  globalCapCount: number;
  globalCapDays: number;
  /** Quiet hours HH:MM in the store timezone, both empty to disable; may cross midnight. */
  quietHoursStart: string;
  quietHoursEnd: string;
};
const OPTIONAL_RUNTIME_SETTING_KEYS = [
  "timezone",
  "globalCapCount",
  "globalCapDays",
  "quietHoursStart",
  "quietHoursEnd",
];
export function isValidEmailStoreTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(value);
  } catch {
    return false;
  }
}
export const createEmptyEmailSenderSettings =
  (): EmailSenderAndDeliverySettings => ({
    storeName: "",
    storeUrl: "",
    fromName: "",
    fromAddress: "",
    replyTo: "",
    postalAddress: "",
    preferencesUrl: "",
    inactivitySeconds: 3600,
    timezone: "UTC",
    globalCapCount: 0,
    globalCapDays: 7,
    quietHoursStart: "",
    quietHoursEnd: "",
  });
export function parseEmailSenderAndDeliverySettings(
  input: unknown,
): EmailSenderAndDeliverySettings {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid sender settings");
  const out = createEmptyEmailSenderSettings();
  for (const key of Object.keys(
    out,
  ) as (keyof EmailSenderAndDeliverySettings)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (key === "inactivitySeconds") {
      const seconds = Number(value ?? 3600);
      if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2592000)
        throw Error("Invalid inactivity delay");
      out[key] = seconds;
    } else if (key === "globalCapCount" || key === "globalCapDays") {
      const n = Number(value ?? out[key]);
      const [min, max] = key === "globalCapCount" ? [0, 50] : [1, 30];
      if (!Number.isSafeInteger(n) || n < min || n > max)
        throw Error("Invalid global frequency cap");
      out[key] = n;
    } else {
      if (value === undefined) continue;
      if (
        typeof value !== "string" ||
        value.length > (key === "postalAddress" ? 1000 : 500) ||
        /[\r\n]/.test(value)
      )
        throw Error("Invalid sender setting: " + key);
      (out as Record<string, unknown>)[key] = value.trim();
    }
  }
  if (!out.timezone) out.timezone = "UTC";
  if (!isValidEmailStoreTimezone(out.timezone))
    throw Error("Invalid store timezone");
  for (const key of ["quietHoursStart", "quietHoursEnd"] as const)
    if (out[key] && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(out[key]))
      throw Error("Quiet hours use HH:MM");
  if (Boolean(out.quietHoursStart) !== Boolean(out.quietHoursEnd))
    throw Error("Set both quiet hours or neither");
  for (const key of ["storeUrl", "preferencesUrl"] as const)
    if (out[key]) {
      const u = new URL(out[key]);
      if (u.protocol !== "https:" || u.username || u.password)
        throw Error("Public URLs must use HTTPS without credentials");
    }
  for (const key of ["fromAddress", "replyTo"] as const)
    if (out[key] && !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(out[key]))
      throw Error("Invalid sender email");
  return out;
}
export function requireCompleteEmailSenderSettings(
  input: unknown,
): EmailSenderAndDeliverySettings {
  const out = parseEmailSenderAndDeliverySettings(input);
  if (
    Object.entries(out).some(
      ([key, v]) => !OPTIONAL_RUNTIME_SETTING_KEYS.includes(key) && !v,
    )
  )
    throw Error(
      "Complete the sender, reply-to, postal address and public URLs in the email editor before activation",
    );
  return out;
}
