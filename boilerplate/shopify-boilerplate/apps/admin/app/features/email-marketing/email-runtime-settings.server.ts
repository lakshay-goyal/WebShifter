/** Single read boundary for per-shop email runtime settings, plus quiet-hours and global-cap scheduling. */
// Precedence per field: client-entered setup wizard row (AgencyChannelSettings "email") > published bundle
// `delivery` > env agency defaults. Callers must use these readers; never read env or bundle.delivery directly.
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  createEmptyEmailSenderSettings,
  parseEmailSenderAndDeliverySettings,
  type EmailSenderAndDeliverySettings,
} from "./email-sender-and-delivery-settings";
import { zonedEmailClock } from "./email-runtime-template-renderer";
import { EMAIL_RUNTIME_SETTINGS_DEFAULTS } from "./email-runtime-profile";
import {
  loadAgencyChannelSettings,
  readAgencyChannelSecret,
} from "../agency-setup/agency-channel-settings.server";

export type EmailRuntimeSettings = EmailSenderAndDeliverySettings & {
  /** "database" when the setup wizard supplied any value, "bundle" for package delivery, "environment" for env defaults. */
  source: "database" | "bundle" | "environment";
};

/** Legacy env defaults for packages without a `delivery` object. Agency defaults only. */
export function readEmailRuntimeSettingsFromEnvironment(
  env: Record<string, string | undefined> = process.env,
): EmailRuntimeSettings {
  return {
    storeName: env.EMAIL_AUTOMATION_STORE_NAME || "",
    storeUrl: env.EMAIL_AUTOMATION_STORE_URL || "",
    fromName: "",
    fromAddress: env.EMAIL_AUTOMATION_FROM || "",
    replyTo: "",
    postalAddress: env.EMAIL_AUTOMATION_POSTAL_ADDRESS || "",
    preferencesUrl: env.EMAIL_AUTOMATION_PREFERENCES_URL || "",
    inactivitySeconds: Number(env.EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS || 3600),
    timezone: env.EMAIL_AUTOMATION_TIMEZONE || EMAIL_RUNTIME_SETTINGS_DEFAULTS.timezone,
    globalCapCount: Number(env.EMAIL_AUTOMATION_GLOBAL_CAP_COUNT || EMAIL_RUNTIME_SETTINGS_DEFAULTS.globalCapCount),
    globalCapDays: Number(env.EMAIL_AUTOMATION_GLOBAL_CAP_DAYS || EMAIL_RUNTIME_SETTINGS_DEFAULTS.globalCapDays),
    quietHoursStart: env.EMAIL_AUTOMATION_QUIET_HOURS_START || "",
    quietHoursEnd: env.EMAIL_AUTOMATION_QUIET_HOURS_END || "",
    source: "environment",
  };
}

const OVERLAY_KEYS = Object.keys(createEmptyEmailSenderSettings()) as (keyof EmailSenderAndDeliverySettings)[];

/** Overlay client-entered values (non-empty) over a base. Stored values were validated when saved. */
export function overlayStoredEmailRuntimeSettings(
  base: EmailRuntimeSettings,
  stored: Record<string, unknown> | null | undefined,
): EmailRuntimeSettings {
  if (!stored) return base;
  const out = { ...base } as Record<string, unknown>;
  let changed = false;
  for (const key of OVERLAY_KEYS) {
    const value = stored[key];
    if (value === undefined || value === null || value === "") continue;
    out[key] = typeof base[key] === "number" ? Number(value) : String(value);
    changed = true;
  }
  return { ...(out as EmailRuntimeSettings), source: changed ? "database" : base.source };
}

/** Resolve runtime settings from a parsed bundle `delivery` object (or env defaults), then wizard values. */
export function resolveEmailRuntimeSettings(
  delivery: unknown,
  env: Record<string, string | undefined> = process.env,
  stored?: Record<string, unknown> | null,
): EmailRuntimeSettings {
  const base: EmailRuntimeSettings =
    delivery && typeof delivery === "object"
      ? { ...parseEmailSenderAndDeliverySettings(delivery), source: "bundle" }
      : readEmailRuntimeSettingsFromEnvironment(env);
  return overlayStoredEmailRuntimeSettings(base, stored);
}

/** Client-entered (wizard) email settings for a shop; {} when nothing is stored. */
export async function loadStoredEmailRuntimeSettings(
  shop: string,
  database: Pick<PrismaClient, "agencyChannelSettings"> = db,
): Promise<Record<string, unknown>> {
  return (await loadAgencyChannelSettings(shop, "email", database)).settings;
}

export type EmailDeliveryCredentials = {
  resendApiKey: string;
  webhookSecret: string;
  bridgeSecret: string;
  /** "true" / "false" / "" (unknown) - whether provider open/click tracking is configured. */
  trackingEnabled: "true" | "false" | "";
  storeCurrency: string;
};

/** Env secrets are agency defaults for the env-bound shop, or for every shop when no shop is bound. */
export function emailEnvironmentDefaultsApplyTo(
  shop: string,
  env: Record<string, string | undefined> = process.env,
) {
  return !env.EMAIL_AUTOMATION_SHOP || env.EMAIL_AUTOMATION_SHOP === shop;
}

/** Provider credentials and delivery flags: wizard values first, env defaults second. Server-only. */
export async function getEmailDeliveryCredentials(
  shop: string,
  database: Pick<PrismaClient, "agencyChannelSettings"> = db,
  env: Record<string, string | undefined> = process.env,
): Promise<EmailDeliveryCredentials> {
  const [stored, resendApiKey, webhookSecret, bridgeSecret] = await Promise.all([
    loadStoredEmailRuntimeSettings(shop, database),
    readAgencyChannelSecret(shop, "email", "resendApiKey", database),
    readAgencyChannelSecret(shop, "email", "webhookSecret", database),
    readAgencyChannelSecret(shop, "email", "bridgeSecret", database),
  ]);
  const envOk = emailEnvironmentDefaultsApplyTo(shop, env);
  const tracking = String(stored.trackingEnabled ?? (envOk ? env.EMAIL_TRACKING_ENABLED || "" : ""));
  return {
    resendApiKey: resendApiKey || (envOk ? env.RESEND_API_KEY || "" : ""),
    webhookSecret: webhookSecret || (envOk ? env.EMAIL_AUTOMATION_WEBHOOK_SECRET || "" : ""),
    bridgeSecret: bridgeSecret || (envOk ? env.EMAIL_AUTOMATION_BRIDGE_SECRET || "" : ""),
    trackingEnabled: tracking === "true" ? "true" : tracking === "false" ? "false" : "",
    storeCurrency: String(stored.storeCurrency || env.EMAIL_AUTOMATION_STORE_CURRENCY || ""),
  };
}

/** The only supported way to read a shop's email runtime settings. */
export async function getEmailRuntimeSettings(
  shop: string,
  database: PrismaClient = db,
): Promise<EmailRuntimeSettings> {
  const installed = await database.emailAutomationPackage.findUnique({
    where: { shop },
  });
  let delivery: unknown;
  try {
    delivery = installed ? JSON.parse(installed.payload).delivery : undefined;
  } catch {
    delivery = undefined;
  }
  return resolveEmailRuntimeSettings(
    delivery,
    process.env,
    await loadStoredEmailRuntimeSettings(shop, database),
  );
}

const minutesOf = (hhmm: string) =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Earliest time at or after `at` outside quiet hours in the store timezone (deferral, never drop). */
export function nextEmailSendTimeOutsideQuietHours(
  at: number,
  settings: Pick<EmailSenderAndDeliverySettings, "timezone" | "quietHoursStart" | "quietHoursEnd">,
): number {
  if (!settings.quietHoursStart || !settings.quietHoursEnd) return at;
  const start = minutesOf(settings.quietHoursStart);
  const end = minutesOf(settings.quietHoursEnd);
  if (start === end) return at;
  let t = at;
  // Two passes absorb a daylight-saving jump landing back inside the window.
  for (let pass = 0; pass < 2; pass++) {
    const c = zonedEmailClock(t, settings.timezone || "UTC");
    const m = c.h * 60 + c.mi;
    const inside = start < end ? m >= start && m < end : m >= start || m < end;
    if (!inside) return t;
    const delta = (end - m + 1440) % 1440;
    t = t + delta * 60_000 - c.s * 1000 - (t % 1000);
  }
  return t;
}

/**
 * Earliest time the global cap allows another commercial send, given the start times of this customer's
 * commercial sends. Returns `at` when the cap is disabled or not reached.
 */
export function nextEmailSendTimeUnderGlobalCap(
  at: number,
  recentCommercialSendTimes: number[],
  settings: Pick<EmailSenderAndDeliverySettings, "globalCapCount" | "globalCapDays">,
): number {
  if (!settings.globalCapCount) return at;
  const window = settings.globalCapDays * 86_400_000;
  const inWindow = recentCommercialSendTimes
    .filter((t) => t > at - window && t <= at)
    .sort((a, b) => a - b);
  if (inWindow.length < settings.globalCapCount) return at;
  return inWindow[inWindow.length - settings.globalCapCount] + window + 1000;
}
