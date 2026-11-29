/** Server-owned shop bindings and role credentials; no browser-selected tenant or destination. */
import { timingSafeEqual } from "node:crypto";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
import { pinterestProfileForClient } from "./pinterest-client-profile";
import {
  loadAgencyChannelSettings,
  readAgencyChannelSecret,
} from "../agency-setup/agency-channel-settings.server";

/** Client-entered connection (setup wizard) for this client's profile. Tokens are read server-side only. */
export async function readStoredPinterestConnection(
  shop: string,
  environment: Record<string, string | undefined> = process.env,
  profile: PinterestProfile = pinterestProfileForClient(),
): Promise<PinterestConnection | null> {
  const stored = await loadAgencyChannelSettings(shop, "pinterest");
  const baseUrl = String(stored.settings.baseUrl || "");
  const tenantId = String(stored.settings.tenantId || "");
  if (!baseUrl || !tenantId) return null;
  const [viewerToken, operatorToken, feedToken] = await Promise.all(
    ["viewerToken", "operatorToken", "feedToken"].map((field) =>
      readAgencyChannelSecret(shop, "pinterest", field),
    ),
  );
  if (!viewerToken || !operatorToken || !feedToken) return null;
  return validatePinterestConnectionValues(
    { shop, profile, tenantId, baseUrl, viewerToken, operatorToken, feedToken, workerToken: "" },
    environment,
  );
}

/** Same origin, tenant and independent-secret rules as the env mapping. */
export function validatePinterestConnectionValues(
  value: PinterestConnection,
  environment: Record<string, string | undefined> = process.env,
): PinterestConnection {
  const url = new URL(value.baseUrl);
  const local =
    environment.NODE_ENV !== "production" &&
    environment.PINTEREST_AGENT_ALLOW_LOCAL_HTTP === "true" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !local) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw Error("Configure a credential-free HTTPS service origin");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value.tenantId))
    throw Error("Invalid fixed tenant");
  const tokens = [value.viewerToken, value.operatorToken, value.feedToken];
  if (
    tokens.some((t) => Buffer.byteLength(t) < 32 || /[\r\n]/.test(t)) ||
    new Set(tokens).size !== tokens.length
  )
    throw Error("Configure independent server role secrets");
  return { ...value, baseUrl: url.origin };
}
export type PinterestConnection = {
  shop: string;
  profile: PinterestProfile;
  tenantId: string;
  baseUrl: string;
  viewerToken: string;
  operatorToken: string;
  feedToken: string;
  workerToken: string;
};
export class PinterestConnectionFactory {
  constructor(
    private environment: Record<string, string | undefined> = process.env,
    /** The profile the setup wizard configures for this client (launch unless the client is premium). */
    private storedProfile: PinterestProfile = pinterestProfileForClient(),
  ) {}
  resolve(shop: string, profile: PinterestProfile): PinterestConnection | null {
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
      throw Error("Invalid verified shop");
    const map = JSON.parse(
      this.environment.PINTEREST_AGENT_CONNECTIONS_JSON || "{}",
    );
    const value = map[shop]?.[profile];
    if (!value) return null;
    const url = new URL(String(value.base_url || ""));
    const local =
      this.environment.NODE_ENV !== "production" &&
      this.environment.PINTEREST_AGENT_ALLOW_LOCAL_HTTP === "true" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !local) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      throw Error("Configure a credential-free HTTPS service origin");
    const tenantId = String(value.tenant_id || "");
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(tenantId))
      throw Error("Invalid fixed tenant");
    const used = new Set<string>();
    const secret = (name: string) => {
      const ref = String(value[name] || "");
      const token = this.environment[ref] || "";
      if (
        !/^[A-Z][A-Z0-9_]{1,100}$/.test(ref) ||
        Buffer.byteLength(token) < 32 ||
        /[\r\n]/.test(token) ||
        used.has(token)
      )
        throw Error("Configure independent server role secrets");
      used.add(token);
      return token;
    };
    const connection = {
      shop,
      profile,
      tenantId,
      baseUrl: url.origin,
      viewerToken: secret("viewer_token_env"),
      operatorToken: secret("operator_token_env"),
      feedToken: secret("feed_token_env"),
      workerToken: secret("worker_token_env"),
    };
    for (const [otherShop, profiles] of Object.entries(map) as [
      string,
      Record<string, any>,
    ][])
      for (const [otherProfile, other] of Object.entries(profiles)) {
        if (otherShop === shop && otherProfile === profile) continue;
        if (
          other &&
          other.tenant_id === tenantId &&
          other.base_url === value.base_url
        )
          throw Error(
            "Tenant binding cannot be shared by installations or profiles",
          );
        for (const key of [
          "viewer_token_env",
          "operator_token_env",
          "feed_token_env",
          "worker_token_env",
        ])
          if (
            this.environment[other?.[key]] &&
            used.has(this.environment[other[key]]!)
          )
            throw Error("Role secrets cannot be shared between connections");
      }
    return connection;
  }
  require(shop: string, profile: PinterestProfile) {
    const value = this.resolve(shop, profile);
    if (!value)
      throw Error("Configure this Pinterest connection on the server");
    return value;
  }
  /** Client profile: the client's setup-wizard connection first, then the env mapping (agency default). */
  async resolveForShop(
    shop: string,
    profile: PinterestProfile,
  ): Promise<PinterestConnection | null> {
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
      throw Error("Invalid verified shop");
    if (profile === this.storedProfile) {
      const stored = await readStoredPinterestConnection(shop, this.environment, profile);
      if (stored) return stored;
    }
    return this.resolve(shop, profile);
  }
  async requireForShop(shop: string, profile: PinterestProfile) {
    const value = await this.resolveForShop(shop, profile);
    if (!value)
      throw Error("Connect the Pinterest service in Agents setup first");
    return value;
  }
}
export function verifyPinterestBearerToken(request: Request, expected: string) {
  const provided = request.headers.get("authorization") || "";
  const wanted = `Bearer ${expected}`;
  return (
    Buffer.byteLength(provided) === Buffer.byteLength(wanted) &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(wanted))
  );
}
export class PinterestAgentApiClient {
  constructor(
    readonly connection: PinterestConnection,
    private transport: typeof fetch = fetch,
  ) {}
  async dashboard() {
    const value = await this.request("dashboard", "GET");
    if (
      value.tenant_id !== this.connection.tenantId ||
      value.mode !== this.connection.profile
    )
      throw Error("Pinterest service identity mismatch");
    return value;
  }
  report(id: string) {
    if (!/^[a-f0-9]{20}$/.test(id)) throw Error("Choose a saved report");
    return this.request(`reports/${id}`, "GET");
  }
  command(command: string, payload: Record<string, unknown>, key: string) {
    if (!/^[a-z-]{2,40}$/.test(command) || !/^[A-Za-z0-9_-]{16,100}$/.test(key))
      throw Error("Invalid command identity");
    return this.request(`commands/${command}`, "POST", payload, key);
  }
  /** Telemetry feed: GET events?after=<seq> (viewer role). */
  events(after: number, limit = 500) {
    const a = Math.max(0, Math.floor(Number(after) || 0));
    const l = Math.max(1, Math.min(500, Math.floor(limit)));
    return this.request(`events?after=${a}&limit=${l}`, "GET", undefined, undefined, 30000);
  }
  /** Pinterest OAuth token status held by the agent (viewer role); tokens themselves are never returned. */
  tokenHealth() {
    return this.request("token-health", "GET", undefined, undefined, 15000);
  }
  /** Install an OAuth grant on the agent (operator role, write-only). */
  installOAuthGrant(payload: { grant: "authorization_code"; code: string; redirect_uri: string }) {
    if (!/^[A-Za-z0-9._~-]{4,512}$/.test(payload.code)) throw Error("Invalid authorization code");
    return this.request("oauth", "POST", payload, undefined, 30000);
  }
  /** Product/stock change notice; the agent deduplicates by event_id. Short timeout. */
  productEvent(event: {
    event_id: string;
    type: string;
    product_ids: string[];
    occurred_at?: string;
    source?: string;
  }) {
    if (!/^[A-Za-z0-9_.:-]{8,120}$/.test(event.event_id))
      throw Error("Invalid product event identity");
    return this.request("events/product", "POST", event, undefined, 4000);
  }
  private async request(
    path: string,
    method: string,
    payload?: unknown,
    key?: string,
    timeoutMs = 90000,
  ) {
    let response: Response;
    try {
      response = await this.transport(
        `${this.connection.baseUrl}/v1/tenants/${encodeURIComponent(this.connection.tenantId)}/${path}`,
        {
          method,
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            Authorization: `Bearer ${method === "GET" ? this.connection.viewerToken : this.connection.operatorToken}`,
            "Content-Type": "application/json",
            ...(key ? { "Idempotency-Key": key } : {}),
          },
          body: method === "POST" ? JSON.stringify(payload) : undefined,
        },
      );
    } catch {
      throw Error(
        "Pinterest connection interrupted. Refresh status before repeating an operation.",
      );
    }
    if (!response.ok)
      throw Error(
        "Pinterest service rejected this action. Refresh status and check the configured connection.",
      );
    const reader = response.body?.getReader();
    if (!reader) throw Error("Pinterest response missing");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 5000000) {
        await reader.cancel();
        throw Error("Pinterest response exceeds display limit");
      }
      chunks.push(part.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }
}
