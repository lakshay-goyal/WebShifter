/** Server-only credentials and a fixed, tenant-bound Premium API client. */
import {
  requireConfiguredPremiumShop,
  validatePremiumApiBaseUrl,
  PremiumOperationRequestFactory,
} from "./premium-plugin-contracts";
export type PremiumServerConnection = {
  baseUrl: string;
  tenantId: string;
  viewerToken: string;
  operatorToken: string;
  feedToken: string;
  shop: string;
};
export class PremiumPluginConnectionFactory {
  createConnectionForVerifiedShop(shop: string): PremiumServerConnection {
    requireConfiguredPremiumShop(shop, process.env.WHATSAPP_PREMIUM_SHOP ?? "");
    const tenantId = process.env.WHATSAPP_PREMIUM_TENANT_ID ?? "";
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(tenantId))
      throw Error("Configure this store’s Premium tenant ID");
    const [viewerToken, operatorToken, feedToken] = [
      "WHATSAPP_PREMIUM_VIEWER_TOKEN",
      "WHATSAPP_PREMIUM_OPERATOR_TOKEN",
      "WHATSAPP_PREMIUM_FEED_TOKEN",
    ].map((key) => process.env[key] ?? "");
    if (
      [viewerToken, operatorToken, feedToken].some(
        (token) => token.length < 32,
      ) ||
      new Set([viewerToken, operatorToken, feedToken]).size !== 3
    )
      throw Error(
        "Configure three distinct Premium server tokens of at least 32 characters",
      );
    return {
      baseUrl: validatePremiumApiBaseUrl(
        process.env.WHATSAPP_PREMIUM_API_URL ?? "",
      ),
      tenantId,
      viewerToken,
      operatorToken,
      feedToken,
      shop,
    };
  }
  createApiClient(shop: string) {
    return new TenantBoundPremiumApiClient(
      this.createConnectionForVerifiedShop(shop),
    );
  }
}
export class TenantBoundPremiumApiClient {
  constructor(
    private connection: PremiumServerConnection,
    private fetcher: typeof fetch = fetch,
  ) {}
  async executeAllowedOperation(
    operationId: string,
    input: Record<string, unknown>,
    reviewer: string,
  ) {
    const request = new PremiumOperationRequestFactory(
      this.connection.tenantId,
      reviewer,
    ).createRequest(operationId, input);
    const response = await this.fetcher(
      `${this.connection.baseUrl}/tenants/${encodeURIComponent(this.connection.tenantId)}/${request.path}`,
      {
        method: request.method,
        redirect: "error",
        signal: AbortSignal.timeout(55000),
        headers: {
          Authorization: `Bearer ${request.method === "GET" ? this.connection.viewerToken : this.connection.operatorToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        ...(request.method === "GET"
          ? {}
          : { body: JSON.stringify(request.body) }),
      },
    );
    if (!response.ok)
      throw Error(
        `Premium request returned HTTP ${response.status}; inspect the service audit log before retrying a send`,
      );
    const reader = response.body?.getReader();
    let size = 0;
    const parts: Uint8Array[] = [];
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 5000000)
            throw Error("Premium response exceeds dashboard size limit");
          parts.push(value);
        }
      } finally {
        await reader.cancel();
      }
    }
    const buffer = Buffer.concat(parts);
    return JSON.parse(buffer.toString("utf8")) as unknown;
  }
}
