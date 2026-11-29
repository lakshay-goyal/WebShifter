/**
 * Shared protocol: only named operations can reach a fixed configured tenant. The engine owns no operation
 * catalog: each plugin route passes its own profile's catalog (launch: features/pinterest-agent, premium:
 * features/pinterest-agent-premium), so deleting one plugin never removes the other's commands.
 */
export type PinterestProfile = "launch" | "premium";
export type PinterestOperationSpec = {
  id: string;
  label: string;
  fields: readonly string[];
  confirm?: boolean;
};
export function buildPinterestCommand(
  operations: readonly PinterestOperationSpec[],
  operation: string,
  fields: Record<string, string>,
  actor: string,
) {
  const spec = operations.find((item) => item.id === operation);
  if (!spec) throw Error("Choose an available Pinterest action");
  if (spec.confirm && fields.confirm !== "yes")
    throw Error("Review and confirm this exact action first");
  const payload: Record<string, unknown> = { actor };
  for (const name of spec.fields) {
    const value = String(fields[name] || "").trim();
    if (!value || value.length > 100000)
      throw Error("Complete the required action fields");
    if (name === "identifier" && !/^[A-Za-z0-9_-]{1,100}$/.test(value))
      throw Error("Select a known Pin or job");
    if (name === "publish_at" || name === "expires_at") {
      if (
        !/(Z|[+-]\d{2}:\d{2})$/.test(value) ||
        !Number.isFinite(Date.parse(value))
      )
        throw Error("Include a timezone or Z in schedule timestamps");
      payload[name] = new Date(value).toISOString();
    } else if (name === "plan" || name === "observations") {
      const parsed = JSON.parse(value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw Error("Provide a JSON object");
      payload[name] = parsed;
    } else payload[name] = value;
  }
  if (
    operation === "review" &&
    !["daily", "weekly", "monthly"].includes(String(payload.cadence))
  )
    throw Error("Choose a review cadence");
  return payload;
}
export function validatePinterestEvidenceInput(
  value: unknown,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Provide an evidence object");
  const record = value as Record<string, unknown>;
  const allowed = [
    "product_evidence",
    "keywords",
    "launch_research",
    "performance",
    "orders",
    "orders_coverage_complete",
    "setup_evidence",
    "launch_setup_evidence",
    "board_ids_by_category",
  ];
  if (Object.keys(record).some((key) => !allowed.includes(key)))
    throw Error("Unknown evidence field");
  if (JSON.stringify(record).length > 150000)
    throw Error("Evidence import exceeds size limit");
  for (const key of [
    "keywords",
    "launch_research",
    "performance",
    "orders",
    "launch_setup_evidence",
  ])
    if (
      record[key] !== undefined &&
      (!Array.isArray(record[key]) || record[key].length > 1000)
    )
      throw Error("Evidence streams must be bounded arrays");
  for (const key of [
    "product_evidence",
    "setup_evidence",
    "board_ids_by_category",
  ])
    if (
      record[key] !== undefined &&
      (!record[key] ||
        typeof record[key] !== "object" ||
        Array.isArray(record[key]))
    )
      throw Error("Evidence settings must be objects");
  if (
    record.orders_coverage_complete !== undefined &&
    typeof record.orders_coverage_complete !== "boolean"
  )
    throw Error("Coverage must be an explicit boolean");
  return record;
}
