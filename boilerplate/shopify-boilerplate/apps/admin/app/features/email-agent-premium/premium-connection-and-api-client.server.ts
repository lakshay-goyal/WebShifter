/** Resolve client-owned premium connections from verified installation identity. */
import { timingSafeEqual } from "node:crypto";

export interface PremiumConnection {
  shop: string;
  tenantId: string;
  baseUrl: string;
  apiToken: string;
  readToken: string;
  snapshotToken: string;
  workerToken: string;
  eventSecret: string;
  ledgerComplete: boolean;
  trackingState: "enabled" | "disabled" | "unknown";
}
export class PremiumBridgeError extends Error {
  constructor(
    public readonly ambiguous = false,
    public readonly status = 502,
  ) {
    super(
      ambiguous
        ? "Premium command outcome is unknown. Refresh before taking another action."
        : "Premium service is unavailable or rejected this request. Check connection and source coverage.",
    );
  }
}
export class PremiumConnectionResolver {
  constructor(
    private readonly environment: Record<
      string,
      string | undefined
    > = process.env,
  ) {}
  resolve(shop: string): PremiumConnection | null {
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) return null;
    let mapping: Record<string, Record<string, unknown>>;
    try {
      mapping = JSON.parse(
        this.environment.EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON || "{}",
      );
    } catch {
      throw new PremiumBridgeError(false, 503);
    }
    const value = mapping[shop];
    if (!value || typeof value !== "object") return null;
    const tenantId = String(value.tenant_id || "");
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(tenantId))
      throw new PremiumBridgeError(false, 503);
    let url: URL;
    try {
      url = new URL(String(value.base_url || ""));
    } catch {
      throw new PremiumBridgeError(false, 503);
    }
    const fixture =
      this.environment.NODE_ENV !== "production" &&
      this.environment.EMAIL_AGENT_PREMIUM_ALLOW_LOCAL_HTTP === "true" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (!fixture && url.protocol !== "https:") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      throw new PremiumBridgeError(false, 503);
    for (const [otherShop, other] of Object.entries(mapping)) {
      if (otherShop === shop || !other || typeof other !== "object") continue;
      let otherOrigin = "";
      try {
        otherOrigin = new URL(String(other.base_url || "")).origin;
      } catch {
        continue;
      }
      if (
        String(other.tenant_id || "") === tenantId &&
        otherOrigin === url.origin
      )
        throw new PremiumBridgeError(false, 503);
      for (const role of ["snapshot_token_env", "worker_token_env"]) {
        const ownReference = String(value[role] || "");
        const otherReference = String(other[role] || "");
        if (
          ownReference &&
          otherReference &&
          this.environment[ownReference] &&
          this.environment[ownReference] === this.environment[otherReference]
        )
          throw new PremiumBridgeError(false, 503);
      }
    }
    const secret = (key: string, required = true) => {
      const name = String(value[key] || "");
      if (!name && !required) return "";
      if (
        !/^[A-Z][A-Z0-9_]{1,100}$/.test(name) ||
        !this.environment[name] ||
        /[\r\n]/.test(this.environment[name]!)
      )
        throw new PremiumBridgeError(false, 503);
      return this.environment[name]!;
    };
    return {
      shop,
      tenantId,
      baseUrl: url.origin,
      apiToken: secret("api_token_env"),
      readToken: secret("read_token_env"),
      snapshotToken: secret("snapshot_token_env"),
      workerToken: secret("worker_token_env"),
      eventSecret: secret("event_secret_env", false),
      ledgerComplete: value.ledger_complete === true,
      trackingState:
        value.tracking_state === "enabled"
          ? "enabled"
          : value.tracking_state === "disabled"
            ? "disabled"
            : "unknown",
    };
  }
  require(shop: string): PremiumConnection {
    const connection = this.resolve(shop);
    if (!connection) throw new PremiumBridgeError(false, 503);
    return connection;
  }
}
export function verifyPremiumBearerToken(
  request: Request,
  expected: string,
): boolean {
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  return (
    !!expected &&
    Buffer.byteLength(supplied) === Buffer.byteLength(expected) &&
    timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  );
}
export interface PremiumApiPort {
  read(
    resource:
      | "capabilities"
      | "dashboard"
      | "campaigns"
      | "audience"
      | "experiments"
      | "settings"
      | "sync-state",
  ): Promise<any>;
  campaign(id: string): Promise<any>;
  command(
    name: PremiumCommand,
    payload?: Record<string, unknown>,
    identifier?: string,
  ): Promise<any>;
}
export type PremiumCommand =
  | "run"
  | "draft"
  | "preview"
  | "approve"
  | "queue"
  | "cancel"
  | "journeys"
  | "experiment-create"
  | "experiment-queue"
  | "experiment-evaluate"
  | "settings"
  | "sender-audit"
  | "report-send"
  | "worker"
  | "privacy-erase"
  | "pause"
  | "erase-tenant"
  | "resume";
export class PremiumApiClient implements PremiumApiPort {
  constructor(
    readonly connection: PremiumConnection,
    private readonly transport: typeof fetch = fetch,
    private readonly operator = true,
  ) {}
  private async request(path: string, method = "GET", payload?: unknown) {
    const token = this.operator
      ? this.connection.apiToken
      : this.connection.readToken;
    let response: Response;
    try {
      response = await this.transport(
        `${this.connection.baseUrl}/v1/tenants/${encodeURIComponent(this.connection.tenantId)}/${path}`,
        {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            ...(method === "POST"
              ? { "Content-Type": "application/json" }
              : {}),
          },
          body: method === "POST" ? JSON.stringify(payload || {}) : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(90_000),
        },
      );
    } catch {
      throw new PremiumBridgeError(method === "POST");
    }
    if (!response.ok)
      throw new PremiumBridgeError(
        method === "POST" && response.status >= 500,
        response.status >= 500 ? 502 : 400,
      );
    const reader = response.body?.getReader();
    if (!reader) throw new PremiumBridgeError(method === "POST");
    let size = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.length;
      if (size > 5_000_000) {
        await reader.cancel();
        throw new PremiumBridgeError(method === "POST");
      }
      chunks.push(result.value);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new PremiumBridgeError(method === "POST");
    }
  }
  read(
    resource:
      | "capabilities"
      | "dashboard"
      | "campaigns"
      | "audience"
      | "experiments"
      | "settings"
      | "sync-state",
  ) {
    return this.request(resource);
  }
  campaign(id: string) {
    return this.request(`campaigns/${this.identifier(id)}`);
  }
  private identifier(id: string) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,150}$/.test(id))
      throw new PremiumBridgeError(false, 400);
    return encodeURIComponent(id);
  }
  command(
    name: PremiumCommand,
    payload: Record<string, unknown> = {},
    id = "",
  ) {
    const paths: Record<PremiumCommand, string> = {
      run: "run",
      draft: "campaigns",
      preview: `campaigns/${id ? this.identifier(id) : "missing"}/preview`,
      approve: `campaigns/${id ? this.identifier(id) : "missing"}/approve`,
      queue: `campaigns/${id ? this.identifier(id) : "missing"}/queue`,
      cancel: `campaigns/${id ? this.identifier(id) : "missing"}/cancel`,
      journeys: "journeys",
      "experiment-create": "experiments",
      "experiment-queue": `experiments/${id ? this.identifier(id) : "missing"}/queue`,
      "experiment-evaluate": `experiments/${id ? this.identifier(id) : "missing"}/evaluate`,
      settings: "settings",
      "sender-audit": "sender-audit",
      "report-send": `reports/${id ? this.identifier(id) : "missing"}/send`,
      worker: "worker",
      "privacy-erase": "privacy/erase",
      pause: "pause",
      "erase-tenant": "privacy/erase-tenant",
      resume: "resume",
    };
    if (!(name in paths)) throw new PremiumBridgeError(false, 400);
    return this.request(
      paths[name],
      "POST",
      name === "erase-tenant" || name === "resume"
        ? { ...payload, confirm: this.connection.tenantId }
        : payload,
    );
  }
}
