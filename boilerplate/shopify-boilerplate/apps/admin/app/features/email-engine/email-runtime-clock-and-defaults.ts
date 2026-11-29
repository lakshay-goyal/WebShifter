/**
 * Tier-neutral email runtime primitives shared by the runtime settings reader (all tiers) and the one-time native
 * flow renderer: the render error type, the IANA timezone clock and the delivery-setting defaults. The native
 * renderer and profile re-export these, so their public API is unchanged.
 */
export type EmailRuntimeRenderErrorCode =
  | "missing_variable"
  | "unsafe_url"
  | "invalid_money"
  | "invalid_date"
  | "syntax";
export class EmailRuntimeRenderError extends Error {
  constructor(
    readonly code: EmailRuntimeRenderErrorCode,
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}
export const failEmailRuntimeRender = (
  code: EmailRuntimeRenderErrorCode,
  detail: string,
): never => {
  throw new EmailRuntimeRenderError(code, detail);
};

/** Calendar date and time-of-day of an instant in an IANA timezone. */
export function zonedEmailClock(epochMs: number, timeZone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(new Date(epochMs));
  } catch {
    return failEmailRuntimeRender("invalid_date", `unknown timezone: ${timeZone}`);
  }
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? 0);
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    h: get("hour") % 24,
    mi: get("minute"),
    s: get("second"),
  };
}

/** Delivery-setting defaults applied when neither the setup wizard nor a package supplies a value. */
export const EMAIL_RUNTIME_SETTINGS_DEFAULTS = {
  timezone: "UTC",
  globalCapCount: 0,
  globalCapDays: 7,
  quietHoursStart: "",
  quietHoursEnd: "",
};
