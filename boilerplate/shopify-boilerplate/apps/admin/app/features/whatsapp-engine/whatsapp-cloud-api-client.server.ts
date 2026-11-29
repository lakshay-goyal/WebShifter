/** Encrypt provider credentials, verify signatures and call the client-owned WhatsApp Cloud API. */
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
export type WhatsAppCloudApiCredentials = {
  appId: string;
  wabaId: string;
  phoneId: string;
  apiVersion: string;
  token: string;
  appSecret: string;
  verifyToken: string;
};
export type WhatsAppBusinessAccountConnection = {
  credentials: string;
  accountKey: string;
  active: boolean;
  verifiedAt: number;
  webhookVerifiedAt: number;
  subscribedAt: number;
  retentionDays: number;
  phoneLabel: string;
  generation: string;
};
function deriveWhatsAppCredentialEncryptionKey() {
  const key = Buffer.from(process.env.WHATSAPP_ENCRYPTION_KEY ?? "", "base64");
  if (key.length !== 32)
    throw new Error(
      "Configure a 32-byte base64 WHATSAPP_ENCRYPTION_KEY on the app server",
    );
  return key;
}
export function encryptWhatsAppCloudApiCredentials(
  value: WhatsAppCloudApiCredentials,
  shop: string,
) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      deriveWhatsAppCredentialEncryptionKey(),
      iv,
    );
  cipher.setAAD(Buffer.from(shop));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), body]
    .map((b) => b.toString("base64"))
    .join(".");
}
export function decryptWhatsAppCloudApiCredentials(
  value: string,
  shop: string,
): WhatsAppCloudApiCredentials {
  const [iv, tag, body] = value.split(".").map((s) => Buffer.from(s, "base64"));
  const cipher = createDecipheriv(
    "aes-256-gcm",
    deriveWhatsAppCredentialEncryptionKey(),
    iv,
  );
  cipher.setAAD(Buffer.from(shop));
  cipher.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([cipher.update(body), cipher.final()]).toString(),
  ) as WhatsAppCloudApiCredentials;
}
export function compareWhatsAppSecretsInConstantTime(a: string, b: string) {
  const first = Buffer.from(a),
    second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
export function verifyMetaWhatsAppWebhookSignature(
  body: string,
  signature: string,
  secret: string,
) {
  return (
    /^sha256=[a-f0-9]{64}$/.test(signature) &&
    compareWhatsAppSecretsInConstantTime(
      signature,
      `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
    )
  );
}
export function parseWhatsAppCloudApiCredentials(
  form: FormData,
  old?: WhatsAppCloudApiCredentials,
): WhatsAppCloudApiCredentials {
  const get = (name: keyof WhatsAppCloudApiCredentials) =>
    String(form.get(name) ?? "").trim() || old?.[name] || "";
  const c = {
    appId: get("appId"),
    wabaId: get("wabaId"),
    phoneId: get("phoneId"),
    apiVersion: get("apiVersion"),
    token: get("token"),
    appSecret: get("appSecret"),
    verifyToken: old?.verifyToken ?? randomBytes(24).toString("hex"),
  };
  if (
    ![c.appId, c.wabaId, c.phoneId].every((x) => /^\d{5,30}$/.test(x)) ||
    !/^v\d{2}\.0$/.test(c.apiVersion) ||
    !/^[\x21-\x7E]{20,4096}$/.test(c.token) ||
    !/^[a-fA-F0-9]{32}$/.test(c.appSecret)
  )
    throw new Error(
      "Supply your Meta app ID, account ID, phone-number ID, API version, system-user token and app secret",
    );
  return c;
}
export async function requestWhatsAppGraphApi(
  c: WhatsAppCloudApiCredentials,
  path: string,
  method = "GET",
  params: Record<string, string> = {},
  fetcher: typeof fetch = fetch,
) {
  if (
    !/^v\d{2}\.0$/.test(c.apiVersion) ||
    (!/^\d{5,30}(?:\/(?:phone_numbers|messages|subscribed_apps|message_templates))?$/.test(
      path,
    ) &&
      path !== "debug_token")
  )
    throw new Error("Invalid Meta endpoint");
  const url = new URL(`https://graph.facebook.com/${c.apiVersion}/${path}`);
  url.searchParams.set(
    "appsecret_proof",
    createHmac("sha256", c.appSecret).update(c.token).digest("hex"),
  );
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = await fetcher(url, {
    method,
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  const body = (await response.json()) as {
    data?: Record<string, unknown>[];
    error?: { code?: number };
    success?: boolean;
    id?: string;
    messages?: { id: string }[];
    paging?: { cursors?: { after?: string }; next?: string };
  };
  if (!response.ok || body.error)
    throw new Error(
      `Meta request failed (${body.error?.code ?? response.status}). Check permissions, account and number registration.`,
    );
  return body;
}
export async function verifyWhatsAppBusinessAccountCredentials(
  c: WhatsAppCloudApiCredentials,
) {
  // Token-app binding prevents saving one app's token with another app's webhook secret.
  const debug = await requestWhatsAppGraphApi(
    { ...c, token: `${c.appId}|${c.appSecret}` },
    "debug_token",
    "GET",
    { input_token: c.token },
  );
  const info = debug.data as unknown as {
    app_id?: string;
    is_valid?: boolean;
    scopes?: string[];
    expires_at?: number;
  };
  if (
    !info?.is_valid ||
    String(info.app_id) !== c.appId ||
    !["whatsapp_business_management", "whatsapp_business_messaging"].every(
      (s) => info.scopes?.includes(s),
    ) ||
    (info.expires_at && info.expires_at * 1000 < Date.now())
  )
    throw new Error(
      "Token must belong to this Meta app and grant WhatsApp management and messaging permissions",
    );
  let after = "";
  for (let page = 0; page < 20; page++) {
    const phones = await requestWhatsAppGraphApi(
      c,
      `${c.wabaId}/phone_numbers`,
      "GET",
      {
        fields: "id,display_phone_number,verified_name",
        limit: "100",
        ...(after ? { after } : {}),
      },
    );
    const match = phones.data?.find((p) => String(p.id) === c.phoneId);
    if (match) return String(match.display_phone_number ?? c.phoneId);
    after = phones.paging?.cursors?.after ?? "";
    if (!after || !phones.paging?.next) break;
  }
  throw new Error(
    "Phone-number ID does not belong to the configured WhatsApp account",
  );
}
export async function sendWhatsAppCloudApiMessage(
  c: WhatsAppCloudApiCredentials,
  payload: unknown,
  fetcher: typeof fetch = fetch,
) {
  const url = new URL(
    `https://graph.facebook.com/${c.apiVersion}/${c.phoneId}/messages`,
  );
  url.searchParams.set(
    "appsecret_proof",
    createHmac("sha256", c.appSecret).update(c.token).digest("hex"),
  );
  const response = await fetcher(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  const body = (await response.json()) as {
    messages?: { id: string }[];
    error?: { code?: number };
  };
  if (!response.ok || body.error || !body.messages?.[0]?.id)
    throw new Error(
      `Meta did not accept the message (${body.error?.code ?? response.status}). Check delivery history before retrying.`,
    );
  return body.messages[0].id;
}
