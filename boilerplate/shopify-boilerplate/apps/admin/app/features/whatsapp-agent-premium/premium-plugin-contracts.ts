/** Shared, non-secret command and feed contracts for the optional Premium integration. */
import operationCatalog from "./premium-operation-catalog.json";
import feedFields from "./premium-feed-record-fields.json";
export type PremiumOperationField = {
  name: string;
  label: string;
  type: string;
};
export type PremiumOperationDefinition = {
  id: string;
  label: string;
  path: string;
  method: string;
  fields: PremiumOperationField[];
  body: Record<string, unknown>;
  group: string;
  confirm: boolean;
};
export const premiumOperations =
  operationCatalog as PremiumOperationDefinition[];
export const premiumFeedKinds = Object.keys(feedFields);
export function requireConfiguredPremiumShop(
  shop: string,
  configuredShop: string,
) {
  if (
    !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(configuredShop) ||
    shop !== configuredShop
  )
    throw Error("Premium is not configured for this store");
}
export function validatePremiumApiBaseUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.hostname === "localhost" ||
    url.hostname.endsWith(".local") ||
    url.hostname.endsWith(".localhost") ||
    url.hostname.includes(":") ||
    /^\d+\./.test(url.hostname)
  )
    throw Error("Configure a public HTTPS Premium API URL");
  return url.toString().replace(/\/$/, "");
}
export function readPremiumFeedCursor(value: string | null): [number, number] {
  if (value === null) return [0, 0];
  if (!/^\d{1,2}:\d{1,7}$/.test(value)) throw Error("Invalid feed cursor");
  const [phase, offset] = value.split(":").map(Number);
  if (
    phase >= premiumFeedKinds.length ||
    offset > 1000000 ||
    offset % 100 !== 0
  )
    throw Error("Feed cursor outside retained history");
  return [phase, offset];
}
export function selectPremiumFeedRecordFields(
  kind: string,
  value: Record<string, unknown>,
) {
  const keys = (feedFields as Record<string, string[]>)[kind];
  if (!keys) throw Error("Unsupported feed kind");
  return Object.fromEntries(
    keys
      .filter((key) => Object.hasOwn(value, key))
      .map((key) => [key, value[key]]),
  );
}
export class PremiumOperationRequestFactory {
  constructor(
    private tenantId: string,
    private reviewer: string,
  ) {}
  createRequest(operationId: string, input: Record<string, unknown>) {
    const operation = premiumOperations.find((op) => op.id === operationId);
    if (!operation) throw Error("Choose a supported Premium operation");
    let path = operation.path;
    const body: Record<string, unknown> = { ...operation.body };
    for (const field of operation.fields) {
      const raw = String(input[field.name] ?? "").trim();
      if (raw.length > 64000 || (!raw && !field.type.startsWith("optional_")))
        throw Error(`Enter ${field.label}`);
      if (
        !raw &&
        field.type.startsWith("optional_") &&
        field.type !== "optional_list"
      )
        continue;
      if (path.includes(`{${field.name}}`)) {
        if (!/^[A-Za-z0-9_:-]{1,200}$/.test(raw))
          throw Error("Invalid record identifier");
        path = path.replace(`{${field.name}}`, encodeURIComponent(raw));
        continue;
      }
      const value = field.type.endsWith("list")
        ? raw
            .split(/\r?\n/)
            .map((v) => v.trim())
            .filter(Boolean)
        : field.type === "json"
          ? JSON.parse(raw)
          : field.type.endsWith("number")
            ? Number(raw)
            : raw;
      if (
        field.type.endsWith("number") &&
        (!Number.isFinite(value) || Number(value) < 0)
      )
        throw Error("Enter a valid non-negative amount or sample size");
      if (field.name.startsWith("window_")) {
        body.window = {
          ...((body.window as object) ?? {}),
          [field.name.slice(7)]: value,
        };
      } else body[field.name] = value;
    }
    if (operation.id === "approve_campaign") body.reviewer = this.reviewer;
    if (operation.id === "draft_campaign") body.tenant_id = this.tenantId;
    return { method: operation.method, path, body, operation };
  }
}
