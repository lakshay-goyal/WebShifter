/**
 * /app/setup: the client enters every agent credential and setting in their own admin. Everything persists per
 * shop; secrets are encrypted and only "set • last 4" ever reaches the browser. Generated secrets (scheduler,
 * storefront bridge) are shown exactly once, in the action response that created them.
 */
import { randomBytes } from "node:crypto";
import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import db from "../../db.server";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import { isAgencySettingsEncryptionConfigured } from "../../lib/agency-secret-encryption.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import {
  loadAgencyChannelSettings,
  readAgencyChannelSecret,
  saveAgencyChannelSettings,
} from "./agency-channel-settings.server";
import { generateAgencySchedulerSecret } from "./agency-worker-authorization.server";
import { checkEmailSendingDomainDns, normalizeSendingDomain } from "./email-sending-domain-dns-check.server";
import {
  createEmptyEmailSenderSettings,
  parseEmailSenderAndDeliverySettings,
} from "../email-engine/email-sender-and-delivery-settings";
import {
  getEmailDeliveryCredentials,
  getEmailRuntimeSettings,
} from "../email-engine/email-runtime-settings.server";
import { clientPluginTier } from "../plugin-dashboard/plugin-tier";
import { WhatsAppConversationRecordRepository } from "../whatsapp-engine/whatsapp-conversation-record-repository.server";
import type { WhatsAppBusinessAccountConnection } from "../whatsapp-engine/whatsapp-cloud-api-client.server";
import {
  PinterestAgentApiClient,
  PinterestConnectionFactory,
  validatePinterestConnectionValues,
} from "../pinterest-engine/pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "../pinterest-engine/pinterest-workspace-repository.server";
import { normalizePinterestStorefrontBaseUrl } from "../pinterest-engine/pinterest-store-catalog-feed.server";
import { pinterestProfileForClient, pinterestWorkspaceHref } from "../pinterest-engine/pinterest-client-profile";
import { recordAgentEvent } from "../agent-telemetry/agent-telemetry.server";

export const PINTEREST_OAUTH_SCOPES = "boards:read,pins:read,pins:write,user_accounts:read";
const appUrl = () => (process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "");
export const pinterestOAuthRedirectUri = () => `${appUrl()}/pinterest/oauth/callback`;

const SHOP_QUERY = `#graphql
query AgencySetupShop { shop { name email ianaTimezone currencyCode primaryDomain { url host } billingAddress { formatted } } }`;
type ShopFacts = {
  name: string;
  email: string;
  ianaTimezone: string;
  currencyCode: string;
  primaryDomain?: { url: string; host: string };
  billingAddress?: { formatted: string[] };
};

async function readShopFacts(admin: { graphql: (q: string) => Promise<Response> } | undefined) {
  try {
    if (!admin?.graphql) return null;
    const response = await admin.graphql(SHOP_QUERY);
    const body = (await response.json()) as { data?: { shop?: ShopFacts } };
    return body.data?.shop ?? null;
  } catch {
    return null;
  }
}

/** Latest worker_heartbeat per agent and mode. */
async function readLatestHeartbeats(shop: string) {
  try {
    const rows = await db.agentEvent.findMany({
      where: { tenant: shop, type: "worker_heartbeat" },
      orderBy: { occurred_at: "desc" },
      take: 200,
      select: { agent: true, attrs: true, occurred_at: true },
    });
    const latest: Record<string, string> = {};
    for (const row of rows) {
      let mode = "";
      try {
        mode = JSON.parse(row.attrs).mode || "";
      } catch {
        mode = "";
      }
      const key = `${row.agent}:${mode}`;
      latest[key] ??= row.occurred_at.toISOString();
    }
    return latest;
  } catch {
    return {};
  }
}

/**
 * Scheduler jobs shown in the wizard; mirrors scripts/agency-scheduler.mjs tiers. A premium client has no native
 * email worker, so it runs marketing-history maintenance through the agents worker instead.
 */
export function buildAgencySchedulerJobs(
  shop: string,
  base = appUrl(),
  tier: "all" | "one-time" | "premium" = clientPluginTier,
) {
  const q = `shop=${encodeURIComponent(shop)}`;
  const nativeEmail = tier !== "premium";
  return [
    ...(nativeEmail
      ? [{ id: "email", label: "Email delivery", every: "every minute", heartbeat: "email:deliver", url: `${base}/api/email-automation/worker?${q}` }]
      : []),
    { id: "whatsapp", label: "WhatsApp replies and sweep", every: "every minute", heartbeat: "whatsapp:process", url: `${base}/api/whatsapp-worker?${q}` },
    ...(nativeEmail
      ? [{ id: "derive", label: "Email win-back, sunset and birthday scan", every: "daily", heartbeat: "email:derive", url: `${base}/api/email-automation/worker?${q}&mode=derive` }]
      : [{ id: "marketing", label: "Marketing history maintenance", every: "every minute", heartbeat: "email:marketing-history", url: `${base}/api/agents/worker?${q}&mode=marketing-history` }]),
    { id: "pinterest", label: "Pinterest event pull", every: "every 15 minutes", heartbeat: "pinterest:events", url: `${base}/api/agents/worker?${q}&mode=pinterest-events` },
    { id: "rollup", label: "Agents dashboard nightly rollup", every: "nightly", heartbeat: "email:rollup", url: `${base}/api/agents/worker?${q}&mode=rollup` },
  ];
}

type ChecklistItem = { id: string; step: string; label: string; done: boolean; optional?: boolean };

export async function loader({ request }: LoaderFunctionArgs) {
  const { session, admin } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const shop = session.shop;
  const owner = !!session.onlineAccessInfo?.associated_user.account_owner;
  const facts = await readShopFacts(admin as never);
  if (facts?.ianaTimezone)
    await saveAgencyChannelSettings(shop, "telemetry", {
      settings: { shopTimezone: facts.ianaTimezone, shopCurrency: facts.currencyCode },
    }).catch(() => {});
  const [email, scheduler, pinterest, effective, credentials, heartbeats] = await Promise.all([
    loadAgencyChannelSettings(shop, "email"),
    loadAgencyChannelSettings(shop, "scheduler"),
    loadAgencyChannelSettings(shop, "pinterest"),
    getEmailRuntimeSettings(shop),
    getEmailDeliveryCredentials(shop),
    readLatestHeartbeats(shop),
  ]);
  const whatsapp = new WhatsAppConversationRecordRepository(shop);
  const [connection, published, audits] = await Promise.all([
    whatsapp.findRecordById<WhatsAppBusinessAccountConnection>("connection"),
    whatsapp.findRecordById<{ id: string }>("published"),
    whatsapp.listRecords<{ action: string; at: number; details?: Record<string, unknown> }>("audit", undefined, 200),
  ]);
  const leaseExpired = audits
    .filter((row) => row.value.action === "worker.lease_expired")
    .slice(0, 10)
    .map((row) => ({ at: row.value.at, acquiredAt: Number(row.value.details?.acquiredAt || 0) }));
  const workspace = new PinterestWorkspaceRepository(shop);
  // Premium clients configure the premium profile; template and one-time clients the launch profile.
  const pinterestProfile = pinterestProfileForClient();
  const pinterestWorkspaceSettings = await workspace.settings(pinterestProfile);
  let pinterestConfigured = false;
  let pinterestSource: "setup" | "environment" | "" = "";
  try {
    const resolved = await new PinterestConnectionFactory().resolveForShop(shop, pinterestProfile);
    pinterestConfigured = !!resolved;
    pinterestSource = resolved ? (resolved.workerToken ? "environment" : "setup") : "";
  } catch {
    pinterestConfigured = false;
  }
  const schedulerSet = !!scheduler.secrets.schedulerSecret;
  const envSchedulerApplies =
    !!process.env.EMAIL_AUTOMATION_WORKER_SECRET &&
    (!process.env.EMAIL_AUTOMATION_SHOP || process.env.EMAIL_AUTOMATION_SHOP === shop);
  const checklist: ChecklistItem[] = [
    { id: "encryption", step: "email", label: "Server encryption key configured (agency)", done: isAgencySettingsEncryptionConfigured() },
    { id: "resend", step: "email", label: "Resend API key", done: !!credentials.resendApiKey },
    { id: "sender", step: "email", label: "Sender name and address", done: !!(effective.fromName && effective.fromAddress) },
    { id: "store", step: "email", label: "Store name and URL", done: !!(effective.storeName && effective.storeUrl) },
    { id: "postal", step: "email", label: "Postal address and preferences URL (marketing email)", done: !!(effective.postalAddress && effective.preferencesUrl) },
    { id: "webhook", step: "email", label: "Resend webhook signing secret", done: !!credentials.webhookSecret },
    { id: "dns", step: "email", label: "Sending domain SPF, DKIM and DMARC pass", done: email.settings.dnsCheck ? (email.settings.dnsCheck as { pass?: boolean }).pass === true : false },
    { id: "bridge", step: "email", label: "Storefront bridge secret (storefront triggers)", done: !!credentials.bridgeSecret, optional: true },
    { id: "wa-connection", step: "whatsapp", label: "WhatsApp connection verified and subscribed", done: !!(connection?.verifiedAt && connection.subscribedAt), optional: true },
    { id: "wa-webhook", step: "whatsapp", label: "WhatsApp webhook verified", done: !!connection?.webhookVerifiedAt, optional: true },
    // The chatbot workflow is a one-time plugin; premium clients answer from the inbox.
    ...(clientPluginTier !== "premium"
      ? [{ id: "wa-published", step: "whatsapp", label: "WhatsApp workflow published", done: !!published, optional: true }]
      : []),
    { id: "pinterest", step: "pinterest", label: "Pinterest agent connection", done: pinterestConfigured, optional: true },
    { id: "scheduler", step: "scheduler", label: "Scheduler secret generated", done: schedulerSet || envSchedulerApplies },
    { id: "heartbeat", step: "scheduler", label: "Scheduler heartbeat in the last 10 minutes", done: Object.values(heartbeats).some((at) => Date.now() - Date.parse(at) < 600_000) },
  ];
  const storedEmail = email.settings;
  return data(
    {
      shop,
      owner,
      facts: facts
        ? {
            name: facts.name,
            timezone: facts.ianaTimezone,
            currency: facts.currencyCode,
            domain: facts.primaryDomain?.host || "",
            url: facts.primaryDomain?.url || "",
            address: (facts.billingAddress?.formatted || []).join(", "),
          }
        : null,
      encryptionReady: isAgencySettingsEncryptionConfigured(),
      checklist,
      email: {
        // Form values: stored wizard values, else what currently applies (package or env default), else shop facts.
        values: {
          ...createEmptyEmailSenderSettings(),
          ...Object.fromEntries(
            Object.entries(effective).filter(([key]) => key !== "source"),
          ),
          ...storedEmail,
          timezone: String(storedEmail.timezone || (effective.source === "environment" && facts?.ianaTimezone) || effective.timezone || "UTC"),
          storeName: String(storedEmail.storeName || effective.storeName || facts?.name || ""),
          storeUrl: String(storedEmail.storeUrl || effective.storeUrl || facts?.primaryDomain?.url || ""),
          postalAddress: String(storedEmail.postalAddress || effective.postalAddress || (facts?.billingAddress?.formatted || []).join(", ")),
          trackingEnabled: String(storedEmail.trackingEnabled ?? credentials.trackingEnabled ?? ""),
          storeCurrency: String(storedEmail.storeCurrency || facts?.currencyCode || ""),
          sendingDomain: String(storedEmail.sendingDomain || (effective.fromAddress || "").split("@")[1] || ""),
        },
        source: effective.source,
        secrets: email.secrets,
        envDefaults: {
          resendApiKey: !email.secrets.resendApiKey && !!credentials.resendApiKey,
          webhookSecret: !email.secrets.webhookSecret && !!credentials.webhookSecret,
          bridgeSecret: !email.secrets.bridgeSecret && !!credentials.bridgeSecret,
        },
        dnsCheck: storedEmail.dnsCheck ?? null,
        receiptsUrl: `${appUrl()}/api/email-automation/receipts?shop=${encodeURIComponent(shop)}`,
        testRecipient: (session.onlineAccessInfo?.associated_user as { email?: string } | undefined)?.email || facts?.email || "",
      },
      whatsapp: {
        connection: connection
          ? {
              active: connection.active,
              verifiedAt: connection.verifiedAt,
              webhookVerifiedAt: connection.webhookVerifiedAt,
              subscribedAt: connection.subscribedAt,
              phoneLabel: connection.phoneLabel,
              retentionDays: connection.retentionDays,
            }
          : null,
        published: !!published,
        leaseExpired,
        webhookUrl: `${appUrl()}/api/whatsapp/${shop}`,
      },
      pinterest: {
        settings: {
          baseUrl: String(pinterest.settings.baseUrl || ""),
          tenantId: String(pinterest.settings.tenantId || ""),
          pinterestAppId: String(pinterest.settings.pinterestAppId || ""),
          storefrontBaseUrl: pinterestWorkspaceSettings.storefrontBaseUrl || "",
        },
        secrets: pinterest.secrets,
        profile: pinterestProfile,
        workspaceHref: pinterestWorkspaceHref(pinterestProfile),
        configured: pinterestConfigured,
        source: pinterestSource,
        tokenHealth: pinterest.settings.tokenHealth ?? null,
        oauthRedirectUri: pinterestOAuthRedirectUri(),
      },
      scheduler: {
        secret: scheduler.secrets.schedulerSecret ?? null,
        envDefault: !schedulerSet && envSchedulerApplies,
        jobs: buildAgencySchedulerJobs(shop).map((job) => ({ ...job, lastRun: heartbeats[job.heartbeat] || null })),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

const str = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
/** "" keeps the stored secret, a value replaces it, the clear checkbox removes it. */
const secretInput = (form: FormData, name: string) =>
  form.get(`${name}Clear`) === "yes" ? null : str(form, name) || undefined;

export type AgencySetupActionResult = {
  ok: boolean;
  message: string;
  /** Present once, right after generation; never stored in loader data. */
  revealed?: { label: string; value: string };
  dns?: unknown;
  authorizeUrl?: string;
};

async function sendSetupTestEmail(shop: string, to: string) {
  const settings = await getEmailRuntimeSettings(shop);
  const { resendApiKey } = await getEmailDeliveryCredentials(shop);
  if (!resendApiKey) throw new Error("Save the Resend API key first");
  if (!settings.fromAddress || !settings.fromName) throw new Error("Save the sender name and address first");
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(to)) throw new Error("Enter a valid test recipient");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `setup-test-${shop}-${Date.now()}`,
    },
    body: JSON.stringify({
      from: `${settings.fromName} <${settings.fromAddress}>`,
      ...(settings.replyTo ? { reply_to: settings.replyTo } : {}),
      to: [to],
      subject: `Test email from ${settings.storeName || shop}`,
      text: `This is a test email from your store's email automation setup.\n\nSender: ${settings.fromAddress}\nStore: ${settings.storeUrl || shop}\n`,
      html: `<p>This is a test email from your store's email automation setup.</p><p>Sender: ${settings.fromAddress}</p>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!response.ok || !body.id)
    throw new Error(`Resend rejected the test email (${response.status}${body.message ? `: ${String(body.message).slice(0, 160)}` : ""})`);
  return body.id;
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSettingsOwner(session);
  requireSameOriginMarketingFormPost(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = str(form, "intent");
  const ok = (message: string, extra: Partial<AgencySetupActionResult> = {}) =>
    data<AgencySetupActionResult>({ ok: true, message, ...extra });
  try {
    if (intent === "save-email") {
      const parsed = parseEmailSenderAndDeliverySettings({
        storeName: str(form, "storeName"),
        storeUrl: str(form, "storeUrl"),
        fromName: str(form, "fromName"),
        fromAddress: str(form, "fromAddress"),
        replyTo: str(form, "replyTo"),
        postalAddress: str(form, "postalAddress"),
        preferencesUrl: str(form, "preferencesUrl"),
        inactivitySeconds: Number(str(form, "inactivitySeconds") || 3600),
        timezone: str(form, "timezone") || "UTC",
        globalCapCount: Number(str(form, "globalCapCount") || 0),
        globalCapDays: Number(str(form, "globalCapDays") || 7),
        quietHoursStart: str(form, "quietHoursStart"),
        quietHoursEnd: str(form, "quietHoursEnd"),
      });
      const tracking = str(form, "trackingEnabled");
      const currency = str(form, "storeCurrency").toUpperCase();
      if (currency && !/^[A-Z]{3}$/.test(currency)) throw new Error("Store currency is a 3-letter ISO code");
      const domain = str(form, "sendingDomain") ? normalizeSendingDomain(str(form, "sendingDomain")) : "";
      const resendApiKey = secretInput(form, "resendApiKey");
      if (resendApiKey && !/^re_[A-Za-z0-9_]{8,}$/.test(resendApiKey))
        throw new Error("A Resend API key starts with re_");
      const webhookSecret = secretInput(form, "webhookSecret");
      if (webhookSecret && !/^whsec_[A-Za-z0-9+/=]{16,}$/.test(webhookSecret))
        throw new Error("A Resend webhook signing secret starts with whsec_");
      await saveAgencyChannelSettings(shop, "email", {
        settings: {
          ...parsed,
          trackingEnabled: tracking === "true" || tracking === "false" ? tracking : null,
          storeCurrency: currency || null,
          sendingDomain: domain || null,
        },
        secrets: { resendApiKey, webhookSecret, bridgeSecret: form.get("bridgeSecretClear") === "yes" ? null : undefined },
      });
      return ok("Email settings saved for this store. They apply to the next send.");
    }
    if (intent === "generate-bridge-secret") {
      const value = randomBytes(32).toString("base64url");
      await saveAgencyChannelSettings(shop, "email", { secrets: { bridgeSecret: value } });
      return ok("Storefront bridge secret generated. Copy it now into the storefront's EMAIL_AUTOMATION_BRIDGE_SECRET; it will not be shown again.", {
        revealed: { label: "Storefront bridge secret", value },
      });
    }
    if (intent === "dns-check") {
      const stored = await loadAgencyChannelSettings(shop, "email");
      const settings = await getEmailRuntimeSettings(shop);
      const domain = str(form, "sendingDomain") || String(stored.settings.sendingDomain || "") || settings.fromAddress.split("@")[1] || "";
      const result = await checkEmailSendingDomainDns(domain);
      const pass = result.records.every((r) => r.pass);
      await saveAgencyChannelSettings(shop, "email", {
        settings: { dnsCheck: { ...result, pass }, sendingDomain: result.domain },
      });
      return ok(pass ? `DNS for ${result.domain} passes SPF, DKIM and DMARC.` : `DNS for ${result.domain} is incomplete. See the failing records below.`, { dns: result });
    }
    if (intent === "test-email") {
      const id = await sendSetupTestEmail(shop, str(form, "to"));
      await recordAgentEvent({ tenant: shop, agent: "email", type: "sent", id: `email:setup-test:${id}`, attrs: { setup_test: true } });
      return ok(`Test email accepted by Resend (id ${id.slice(0, 12)}…). Check the inbox and spam folder.`);
    }
    if (intent === "generate-scheduler-secret") {
      const value = generateAgencySchedulerSecret();
      await saveAgencyChannelSettings(shop, "scheduler", { secrets: { schedulerSecret: value } });
      return ok("Scheduler secret generated. Configure your scheduler with it now; it will not be shown again. The previous secret stopped working.", {
        revealed: { label: "Scheduler bearer secret", value },
      });
    }
    if (intent === "clear-scheduler-secret") {
      await saveAgencyChannelSettings(shop, "scheduler", { secrets: { schedulerSecret: null } });
      return ok("Scheduler secret removed. Workers now refuse calls for this store until a new secret is generated.");
    }
    if (intent === "save-pinterest") {
      const baseUrl = str(form, "baseUrl");
      const tenantId = str(form, "tenantId");
      const pinterestAppId = str(form, "pinterestAppId");
      if (pinterestAppId && !/^\d{4,30}$/.test(pinterestAppId)) throw new Error("The Pinterest app ID is numeric");
      const secrets = {
        viewerToken: secretInput(form, "viewerToken"),
        operatorToken: secretInput(form, "operatorToken"),
        feedToken: secretInput(form, "feedToken"),
      };
      if (baseUrl || tenantId) {
        const current = await Promise.all(
          (["viewerToken", "operatorToken", "feedToken"] as const).map(async (field) =>
            secrets[field] === null ? "" : secrets[field] || (await readAgencyChannelSecret(shop, "pinterest", field)),
          ),
        );
        if (current.every(Boolean))
          validatePinterestConnectionValues({
            shop,
            profile: pinterestProfileForClient(),
            baseUrl,
            tenantId,
            viewerToken: current[0],
            operatorToken: current[1],
            feedToken: current[2],
            workerToken: "",
          });
        else new URL(baseUrl);
      }
      await saveAgencyChannelSettings(shop, "pinterest", {
        settings: { baseUrl: baseUrl || null, tenantId: tenantId || null, pinterestAppId: pinterestAppId || null },
        secrets,
      });
      const workspace = new PinterestWorkspaceRepository(shop);
      const pinterestProfile = pinterestProfileForClient();
      const current = await workspace.settings(pinterestProfile);
      const storefrontBaseUrl = str(form, "storefrontBaseUrl");
      await workspace.saveSettings(pinterestProfile, {
        ...current,
        storefrontBaseUrl: storefrontBaseUrl ? normalizePinterestStorefrontBaseUrl(storefrontBaseUrl) : undefined,
      });
      return ok("Pinterest connection saved for this store.");
    }
    if (intent === "pinterest-token-health") {
      const connection = await new PinterestConnectionFactory().requireForShop(shop, pinterestProfileForClient());
      const health = await new PinterestAgentApiClient(connection).tokenHealth();
      const summary = {
        status: String(health?.status || health?.token_health?.status || "unknown"),
        expiresAt: health?.expires_at || health?.token_health?.expires_at || null,
        checkedAt: new Date().toISOString(),
      };
      await saveAgencyChannelSettings(shop, "pinterest", { settings: { tokenHealth: summary } });
      return ok(`Pinterest token status: ${summary.status}.`);
    }
    if (intent === "pinterest-oauth-start") {
      const stored = await loadAgencyChannelSettings(shop, "pinterest");
      const clientId = String(stored.settings.pinterestAppId || "");
      if (!clientId) throw new Error("Enter the Pinterest app ID first");
      if (!/^https:\/\//.test(appUrl())) throw new Error("The app needs a public HTTPS SHOPIFY_APP_URL for the OAuth callback");
      const nonce = randomBytes(18).toString("base64url");
      await saveAgencyChannelSettings(shop, "pinterest", {
        settings: { oauthState: { nonce, expiresAt: Date.now() + 15 * 60_000 } },
      });
      const state = Buffer.from(`${shop}:${nonce}`).toString("base64url");
      const authorizeUrl = `https://www.pinterest.com/oauth/?${new URLSearchParams({
        client_id: clientId,
        redirect_uri: pinterestOAuthRedirectUri(),
        response_type: "code",
        scope: PINTEREST_OAUTH_SCOPES,
        state,
      })}`;
      return ok("Open the Pinterest authorization page, approve access, and you will return here.", { authorizeUrl });
    }
    if (intent === "pinterest-oauth-code") {
      const connection = await new PinterestConnectionFactory().requireForShop(shop, pinterestProfileForClient());
      await new PinterestAgentApiClient(connection).installOAuthGrant({
        grant: "authorization_code",
        code: str(form, "code"),
        redirect_uri: str(form, "redirectUri") || pinterestOAuthRedirectUri(),
      });
      return ok("Pinterest authorization sent to the Pinterest agent. Refresh token health to confirm.");
    }
    throw new Error("Unknown setup action");
  } catch (error) {
    if (error instanceof Response) throw error;
    return data<AgencySetupActionResult>(
      { ok: false, message: error instanceof Error ? error.message : "Setup action failed" },
      { status: 400 },
    );
  }
}

/** Public OAuth callback: verify the per-shop state nonce, then hand the code to the agent (never stored here). */
export async function completePinterestOAuthCallback(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  let shop = "";
  let nonce = "";
  try {
    [shop, nonce] = Buffer.from(url.searchParams.get("state") || "", "base64url").toString("utf8").split(":");
  } catch {
    shop = "";
  }
  const fail = (message: string, status = 400) =>
    new Response(`<!doctype html><title>Pinterest</title><p>${message}</p>`, {
      status,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop) || !nonce || !code)
    return fail("This Pinterest authorization link is invalid. Start again from Agents setup.");
  const stored = await loadAgencyChannelSettings(shop, "pinterest");
  const state = stored.settings.oauthState as { nonce?: string; expiresAt?: number } | undefined;
  if (!state?.nonce || state.nonce !== nonce || Number(state.expiresAt || 0) < Date.now())
    return fail("This Pinterest authorization expired. Start again from Agents setup.");
  await saveAgencyChannelSettings(shop, "pinterest", { settings: { oauthState: null } });
  try {
    const connection = await new PinterestConnectionFactory().requireForShop(shop, pinterestProfileForClient());
    await new PinterestAgentApiClient(connection).installOAuthGrant({
      grant: "authorization_code",
      code,
      redirect_uri: pinterestOAuthRedirectUri(),
    });
  } catch {
    return fail("The Pinterest agent did not accept the authorization. Check the connection in Agents setup.", 502);
  }
  return new Response(null, {
    status: 302,
    headers: { Location: `https://${shop}/admin/apps/${process.env.SHOPIFY_API_KEY || ""}/app/setup?step=pinterest&oauth=done` },
  });
}
