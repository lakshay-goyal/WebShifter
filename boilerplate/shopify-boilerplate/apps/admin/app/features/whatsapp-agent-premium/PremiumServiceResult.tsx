/** Render service evidence as readable text and tables; never interpret returned HTML. */
function readableLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
export function PremiumServiceResult({
  value,
  depth = 0,
}: {
  value: unknown;
  depth?: number;
}) {
  if (value === null || value === undefined) return <span>Unavailable</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (typeof value !== "object")
    return (
      <span style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
        {String(value)}
      </span>
    );
  if (depth > 6) return <span>Open the saved report for further detail.</span>;
  if (Array.isArray(value))
    return value.length ? (
      <ol>
        {value.slice(0, 100).map((entry, index) => (
          <li
            key={
              typeof entry === "object" && entry?.id ? String(entry.id) : index
            }
          >
            <PremiumServiceResult value={entry} depth={depth + 1} />
          </li>
        ))}
        {value.length > 100 && (
          <li>
            Showing the first 100 entries. Use the saved report or service audit
            log for the full result.
          </li>
        )}
      </ol>
    ) : (
      <p>No records returned.</p>
    );
  return (
    <dl>
      {Object.entries(value).map(([key, entry]) => (
        <div key={key} style={{ marginBlock: 8 }}>
          <dt style={{ fontWeight: 600 }}>
            {key === "digest" ? "Review fingerprint" : readableLabel(key)}
          </dt>
          <dd style={{ marginInlineStart: 16 }}>
            <PremiumServiceResult value={entry} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
