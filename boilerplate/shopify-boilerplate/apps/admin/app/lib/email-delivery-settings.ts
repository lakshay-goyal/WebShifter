export type EmailDelivery = {
  storeName: string;
  storeUrl: string;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  postalAddress: string;
  preferencesUrl: string;
  inactivitySeconds: number;
};
export const emptyDelivery = (): EmailDelivery => ({
  storeName: "",
  storeUrl: "",
  fromName: "",
  fromAddress: "",
  replyTo: "",
  postalAddress: "",
  preferencesUrl: "",
  inactivitySeconds: 3600,
});
export function parseDelivery(input: unknown): EmailDelivery {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid sender settings");
  const out = emptyDelivery();
  for (const key of Object.keys(out) as (keyof EmailDelivery)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (key === "inactivitySeconds") {
      const seconds = Number(value ?? 3600);
      if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2592000)
        throw Error("Invalid inactivity delay");
      out[key] = seconds;
    } else {
      if (value === undefined) continue;
      if (
        typeof value !== "string" ||
        value.length > (key === "postalAddress" ? 1000 : 500) ||
        /[\r\n]/.test(value)
      )
        throw Error("Invalid sender setting: " + key);
      out[key] = value.trim();
    }
  }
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
export function requireDelivery(input: unknown): EmailDelivery {
  const out = parseDelivery(input);
  if (Object.values(out).some((v) => !v))
    throw Error(
      "Complete the sender, reply-to, postal address and public URLs in the email editor before activation",
    );
  return out;
}
