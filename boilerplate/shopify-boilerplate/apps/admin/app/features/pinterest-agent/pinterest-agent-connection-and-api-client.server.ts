/** Server-owned shop bindings and role credentials; no browser-selected tenant or destination. */
import { timingSafeEqual } from "node:crypto";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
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
  private async request(
    path: string,
    method: string,
    payload?: unknown,
    key?: string,
  ) {
    let response: Response;
    try {
      response = await this.transport(
        `${this.connection.baseUrl}/v1/tenants/${encodeURIComponent(this.connection.tenantId)}/${path}`,
        {
          method,
          redirect: "error",
          signal: AbortSignal.timeout(90000),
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
