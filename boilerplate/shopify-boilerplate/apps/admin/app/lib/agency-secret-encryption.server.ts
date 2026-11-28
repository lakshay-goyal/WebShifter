/** AES-256-GCM encryption for client-entered secrets at rest (same envelope as the WhatsApp credential helper). */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Key: 32-byte base64 AGENCY_SETTINGS_ENCRYPTION_KEY. WHATSAPP_ENCRYPTION_KEY is accepted as a fallback so an
 * existing deployment keeps working; set a distinct key for new deployments.
 */
export function readAgencySettingsEncryptionKey(
  env: Record<string, string | undefined> = process.env,
): Buffer {
  for (const name of ["AGENCY_SETTINGS_ENCRYPTION_KEY", "WHATSAPP_ENCRYPTION_KEY"]) {
    const value = env[name];
    if (!value) continue;
    const key = Buffer.from(value, "base64");
    if (key.length === 32) return key;
  }
  throw new Error(
    "Configure a 32-byte base64 AGENCY_SETTINGS_ENCRYPTION_KEY on the app server before saving secrets",
  );
}

export function isAgencySettingsEncryptionConfigured(
  env: Record<string, string | undefined> = process.env,
) {
  try {
    readAgencySettingsEncryptionKey(env);
    return true;
  } catch {
    return false;
  }
}

/** `aad` binds the ciphertext to its shop and field, so a copied value cannot be replayed elsewhere. */
export function encryptAgencySecret(
  plaintext: string,
  aad: string,
  key: Buffer = readAgencySettingsEncryptionKey(),
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body]
    .map((part) => (typeof part === "string" ? part : part.toString("base64")))
    .join(".");
}

export function decryptAgencySecret(
  envelope: string,
  aad: string,
  key: Buffer = readAgencySettingsEncryptionKey(),
): string {
  const [version, iv, tag, body] = envelope.split(".");
  if (version !== "v1" || !iv || !tag || body === undefined)
    throw new Error("Unsupported secret envelope");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
