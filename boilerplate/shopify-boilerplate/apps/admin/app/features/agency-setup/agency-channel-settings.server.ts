/**
 * Per-shop agent settings entered by the client in the setup wizard. Non-secret values are plain JSON; secrets
 * are AES-256-GCM ciphertext bound to shop, channel and field. Secrets never leave the server: readers return
 * only "set" state and the last four characters.
 */
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import {
  decryptAgencySecret,
  encryptAgencySecret,
} from "../../lib/agency-secret-encryption.server";

export const AGENCY_CHANNELS = ["email", "scheduler", "pinterest", "telemetry"] as const;
export type AgencyChannel = (typeof AGENCY_CHANNELS)[number];

/** Secret fields per channel; anything else is a plain setting. */
export const AGENCY_CHANNEL_SECRET_FIELDS: Record<AgencyChannel, readonly string[]> = {
  email: ["resendApiKey", "webhookSecret", "bridgeSecret"],
  scheduler: ["schedulerSecret"],
  pinterest: ["viewerToken", "operatorToken", "feedToken"],
  telemetry: [],
};

type StoredSecret = { ciphertext: string; last4: string; updatedAt: number };
export type AgencySecretHint = { set: true; last4: string; updatedAt: number };
export type AgencyChannelSettingsView = {
  settings: Record<string, unknown>;
  secrets: Record<string, AgencySecretHint>;
  updatedAt: string | null;
};
type Database = Pick<PrismaClient, "agencyChannelSettings">;

const aadFor = (shop: string, channel: string, field: string) =>
  `agency-settings:${shop}:${channel}:${field}`;

function parseObject(text: string | undefined | null): Record<string, any> {
  try {
    const value = JSON.parse(text || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** Mask for display: never more than the last four characters, and nothing for very short values. */
export function maskAgencySecretLast4(value: string) {
  return value.length >= 12 ? value.slice(-4) : "";
}

export async function loadAgencyChannelSettings(
  shop: string,
  channel: AgencyChannel,
  database: Database = db,
): Promise<AgencyChannelSettingsView> {
  let row: { settings: string; secrets: string; updatedAt: Date } | null = null;
  try {
    row = await database.agencyChannelSettings.findUnique({
      where: { shop_channel: { shop, channel } },
    });
  } catch {
    row = null; // Table missing (not yet migrated): behave as "nothing stored" so env defaults apply.
  }
  const secrets = parseObject(row?.secrets) as Record<string, StoredSecret>;
  return {
    settings: parseObject(row?.settings),
    secrets: Object.fromEntries(
      Object.entries(secrets)
        .filter(([, value]) => value?.ciphertext)
        .map(([field, value]) => [
          field,
          { set: true as const, last4: value.last4 || "", updatedAt: value.updatedAt || 0 },
        ]),
    ),
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

/** Server-only plaintext read. Returns "" when unset or undecryptable (rotated key): callers fall back to env. */
export async function readAgencyChannelSecret(
  shop: string,
  channel: AgencyChannel,
  field: string,
  database: Database = db,
): Promise<string> {
  let row: { secrets: string } | null = null;
  try {
    row = await database.agencyChannelSettings.findUnique({
      where: { shop_channel: { shop, channel } },
      select: { secrets: true },
    });
  } catch {
    return "";
  }
  const stored = (parseObject(row?.secrets) as Record<string, StoredSecret>)[field];
  if (!stored?.ciphertext) return "";
  try {
    return decryptAgencySecret(stored.ciphertext, aadFor(shop, channel, field));
  } catch {
    return "";
  }
}

/** Shops with a stored secret for a field (used to find tenants for shop-less callbacks). */
export async function listShopsWithAgencyChannel(
  channel: AgencyChannel,
  database: Database = db,
): Promise<string[]> {
  try {
    const rows = await database.agencyChannelSettings.findMany({
      where: { channel },
      select: { shop: true },
      take: 500,
    });
    return rows.map((row) => row.shop);
  } catch {
    return [];
  }
}

/**
 * Merge plain settings (undefined keeps, null deletes) and replace or clear secrets
 * (undefined or "" keeps, null clears, string replaces).
 */
export async function saveAgencyChannelSettings(
  shop: string,
  channel: AgencyChannel,
  patch: {
    settings?: Record<string, unknown>;
    secrets?: Record<string, string | null | undefined>;
  },
  database: Database = db,
) {
  const current = await database.agencyChannelSettings.findUnique({
    where: { shop_channel: { shop, channel } },
  });
  const settings = parseObject(current?.settings);
  for (const [key, value] of Object.entries(patch.settings || {})) {
    if (value === undefined) continue;
    if (value === null) delete settings[key];
    else settings[key] = value;
  }
  const secrets = parseObject(current?.secrets) as Record<string, StoredSecret>;
  for (const [field, value] of Object.entries(patch.secrets || {})) {
    if (!AGENCY_CHANNEL_SECRET_FIELDS[channel].includes(field))
      throw new Error(`Unknown secret field ${field}`);
    if (value === undefined || value === "") continue;
    if (value === null) {
      delete secrets[field];
      continue;
    }
    if (/[\r\n]/.test(value) || value.length > 4096)
      throw new Error("Secrets must be a single line under 4096 characters");
    secrets[field] = {
      ciphertext: encryptAgencySecret(value, aadFor(shop, channel, field)),
      last4: maskAgencySecretLast4(value),
      updatedAt: Date.now(),
    };
  }
  const data = { settings: JSON.stringify(settings), secrets: JSON.stringify(secrets) };
  await database.agencyChannelSettings.upsert({
    where: { shop_channel: { shop, channel } },
    create: { shop, channel, ...data },
    update: data,
  });
  return loadAgencyChannelSettings(shop, channel, database);
}

export async function deleteAgencyShopSettings(shop: string, database: Database = db) {
  await database.agencyChannelSettings.deleteMany({ where: { shop } });
}
