import {
  DashboardPage,
  DashboardSection,
  DashboardTasks,
} from "../plugin-dashboard/DashboardLayout";
/** Merchant-facing setup/growth workspace; never renders credentials or executes returned markup. */
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import {
  pinterestOperations,
  type PinterestProfile,
} from "./pinterest-plugin-contracts";
export function PinterestEvidenceView({
  value,
  depth = 0,
}: {
  value: any;
  depth?: number;
}) {
  if (depth > 6) return <p>Further detail is available in the saved report.</p>;
  if (value === null || value === undefined) return <span>Unknown</span>;
  if (typeof value !== "object")
    return (
      <span style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
        {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
      </span>
    );
  return (
    <dl>
      {Object.entries(value)
        .filter(
          ([name]) =>
            ![
              "tenant_id",
              "product_digest",
              "product_fingerprint",
              "configuration_fingerprint",
              "draft_digest",
              "merchant_digest",
              "publication_policy_digest",
              "editable_template_path",
              "selected_fact_keys",
              "provenance",
              "handoff_files",
            ].includes(name),
        )
        .slice(0, 100)
        .map(([name, item]) => (
          <div key={name} style={{ marginBlock: 8 }}>
            <dt>
              <strong>{name.replaceAll("_", " ")}</strong>
            </dt>
            <dd>
              <PinterestEvidenceView value={item} depth={depth + 1} />
            </dd>
          </div>
        ))}
    </dl>
  );
}
export function PinterestReportView({ report }: { report: any }) {
  if (!report) return null;
  const measured = report.metrics || report.baseline || {};
  return (
    <>
      <PinterestEvidenceView
        value={{
          ...(report.period_start
            ? {
                period_start: report.period_start,
                period_end: report.period_end,
              }
            : {}),
          measurements: measured,
        }}
      />
      {report.setup_tasks?.map((task: any) => (
        <details key={task.task_id}>
          <summary>
            {task.title} · {task.status}
          </summary>
          <p>{task.instructions}</p>
          <p>{task.evidence_reference || "Verification pending"}</p>
        </details>
      ))}
      <details>
        <summary>Strategy, findings and recommendations</summary>
        <PinterestEvidenceView
          value={{
            boards: report.boards,
            content_plan: report.content_plan,
            catalog_findings: report.catalog_findings || report.findings,
            seasonal_calendar: report.seasonal_calendar,
            landing_page_opportunities: report.landing_page_opportunities,
            growth_recommendations: report.growth_recommendations,
            paid_growth_proposal: report.paid_growth_proposal,
            additional_feature_results: report.additional_feature_results,
          }}
        />
      </details>
    </>
  );
}
export default function PinterestAgentDashboardPage() {
  const state = useLoaderData<any>();
  const result = useActionData<any>();
  const busy = useNavigation().state !== "idle";
  const profile = state.profile as PinterestProfile;
  const remote = state.remote;

  return (
    <DashboardPage
      heading={
        profile === "premium" ? "Pinterest Agent Premium" : "Pinterest Agent"
      }
    >
      {state.message && <p role="status">{state.message}</p>}
      {result?.message && <p role="status">{result.message}</p>}
      <DashboardTasks
        tasks={[
          {
            id: "pins",
            label: "Pins & publishing",
            description:
              "Review each Pin and its destination before approving publication.",
          },
          {
            id: "reports",
            label: "Reports & plans",
            description:
              "Your latest strategy, measured results and saved deliverables.",
          },
          {
            id: "catalog",
            label: "Catalog & checklist",
            description:
              "Review products and complete your Pinterest setup one task at a time.",
          },
          {
            id: "connection",
            label: "Settings",
            description: "Manage the connection and service preferences.",
          },
        ]}
      >
        <div>
          {" "}
          <DashboardSection heading="Pins awaiting individual review">
            {!remote?.drafts?.length && (
              <p>No drafts yet. Prepare a launch or run a weekly review.</p>
            )}
            {remote?.drafts?.slice(0, 100).map((draft: any) => (
              <article
                key={draft.pin_id || draft.draft_id}
                style={{ borderBottom: "1px solid #ddd", paddingBlock: 12 }}
              >
                <h3>{draft.title}</h3>
                <p>{draft.description}</p>
                <p>{draft.destination_url}</p>
                <p>
                  Pin: {draft.pin_id || draft.draft_id} · Board:{" "}
                  {draft.board_id || "Needs selection"}
                </p>
                {draft.image_url?.startsWith("https://") && (
                  <img
                    src={draft.image_url}
                    alt={draft.alt_text || draft.title}
                    width="120"
                    loading="lazy"
                  />
                )}
              </article>
            ))}
          </DashboardSection>
          <DashboardSection heading="Approved publication status">
            <PinterestEvidenceView value={remote?.jobs || []} />
          </DashboardSection>
          {state.owner && state.settings.enabled && (
            <DashboardSection heading="Actions">
              {pinterestOperations[profile].map((spec) => (
                <details key={spec.id} style={{ marginBlock: 16 }}>
                  <summary>{spec.label}</summary>
                  <Form method="post">
                    <input type="hidden" name="operation" value={spec.id} />
                    <input
                      type="hidden"
                      name="operationKey"
                      value={`${state.operationKey}_${spec.id}`}
                    />
                    {spec.fields.map((name) => (
                      <p key={name}>
                        <label>
                          {name === "identifier"
                            ? "Selected Pin or job ID"
                            : name.replaceAll("_", " ") +
                              (["publish_at", "expires_at"].includes(name)
                                ? " (ISO timestamp with timezone)"
                                : "")}
                          <br />
                          {name === "cadence" ? (
                            <select name={name}>
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                              <option value="monthly">Monthly</option>
                            </select>
                          ) : ["plan", "observations"].includes(name) ? (
                            <textarea
                              name={name}
                              rows={5}
                              maxLength={100000}
                              required
                            />
                          ) : (
                            <input name={name} required maxLength={150} />
                          )}
                        </label>
                      </p>
                    ))}
                    {"confirm" in spec && spec.confirm && (
                      <p>
                        <label>
                          <input
                            type="checkbox"
                            name="confirm"
                            value="yes"
                            required
                          />{" "}
                          I reviewed the exact Pin, media, board, destination
                          and schedule, or the receipt evidence.
                        </label>
                      </p>
                    )}
                    <button disabled={busy}>{spec.label}</button>
                  </Form>
                </details>
              ))}
            </DashboardSection>
          )}
        </div>
        <div>
          {" "}
          {remote?.latest_report && (
            <DashboardSection
              heading={
                profile === "premium"
                  ? "Latest growth review"
                  : "Launch plan and handoff"
              }
            >
              <PinterestReportView report={remote.latest_report} />
              <Form method="post">
                <input
                  type="hidden"
                  name="operation"
                  value="download-handoff"
                />
                <button disabled={busy}>
                  Download report and editable templates (ZIP)
                </button>
              </Form>
            </DashboardSection>
          )}
          {remote?.reports?.length > 0 && (
            <DashboardSection heading="Saved growth reviews">
              {remote.reports.map((report: any) => (
                <Form key={report.id} method="post">
                  <input type="hidden" name="operation" value="view-report" />
                  <input type="hidden" name="identifier" value={report.id} />
                  <p>
                    {report.cadence} · {report.period_start} to{" "}
                    {report.period_end}{" "}
                    <button disabled={busy}>Open saved review</button>
                  </p>
                </Form>
              ))}
            </DashboardSection>
          )}
          {!remote?.latest_report && (
            <DashboardSection heading="Your next chapter starts here">
              <p>
                No reports yet. Complete your connection and request a review
                from Pins & publishing.
              </p>
            </DashboardSection>
          )}
        </div>
        <div>
          {" "}
          {state.owner && (
            <DashboardSection heading="Catalog and setup review">
              <Form method="post">
                <input type="hidden" name="operation" value="preview-catalog" />
                <button disabled={busy}>Load current store catalog</button>
              </Form>
              {state.catalog.slice(0, 100).map((product: any) => (
                <details key={product.product_id} style={{ marginBlock: 12 }}>
                  <summary>
                    {product.title} · {product.category}
                  </summary>
                  <p>{product.product_url}</p>
                  <Form method="post">
                    <input
                      type="hidden"
                      name="operation"
                      value="verify-product"
                    />
                    <input
                      type="hidden"
                      name="productId"
                      value={product.product_id}
                    />
                    <p>
                      <label>
                        <input
                          type="checkbox"
                          name="imageRights"
                          value="yes"
                          defaultChecked={
                            state.evidence.product_evidence?.[
                              product.product_id
                            ]?.image_rights_verified === true
                          }
                        />{" "}
                        We own or have permission to publish this product image
                      </label>
                    </p>
                    <p>
                      <label>
                        <input
                          type="checkbox"
                          name="landingVerified"
                          value="yes"
                        />{" "}
                        I opened this destination and verified the current
                        product and checkout
                      </label>
                    </p>
                    <p>
                      <label>
                        Pinterest board ID for {product.category}
                        <br />
                        <input
                          name="boardId"
                          inputMode="numeric"
                          pattern="[0-9]{1,30}"
                          defaultValue={
                            state.evidence.board_ids_by_category?.[
                              product.category
                            ] || ""
                          }
                        />
                      </label>
                    </p>
                    <button disabled={busy}>Save this product review</button>
                  </Form>
                </details>
              ))}
              {state.catalog.length > 100 && (
                <p>
                  Showing the first 100 products. The agent feed checks the full
                  bounded catalog.
                </p>
              )}
              <h3>Record completed native setup checks</h3>
              <Form method="post">
                <input type="hidden" name="operation" value="verify-setup" />
                <p>
                  <label>
                    Completed task{" "}
                    <select name="taskId">
                      {[
                        "business_account",
                        "website_claim",
                        "native_catalog_sync",
                        "shopping_eligibility",
                        "boards",
                        "tracking_tag",
                        "conversions_api",
                        "landing_page_test",
                        "publishing_access",
                        "image_export",
                        "merchant_handoff",
                        "tracking_purchase_test",
                      ].map((name) => (
                        <option key={name} value={name}>
                          {name.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                </p>
                <p>
                  <label>
                    Verification reference{" "}
                    <input name="evidenceReference" maxLength={300} required />
                  </label>
                </p>
                <p>
                  <label>
                    <input
                      type="checkbox"
                      name="confirm"
                      value="yes"
                      required
                    />{" "}
                    I completed and verified this task in the merchant's account
                    or store
                  </label>
                </p>
                <button disabled={busy}>Save verification</button>
              </Form>
            </DashboardSection>
          )}
          <details>
            <summary>Advanced research imports</summary>{" "}
            {state.owner && (
              <DashboardSection heading="Research and measurement imports">
                <details>
                  <summary>Import dated research or measured evidence</summary>
                  <p>
                    Save dated keyword research, measurements and product
                    image-rights or landing-page verification. Missing evidence
                    stays unknown. Product prices and stock come from this
                    store.
                  </p>
                  <Form method="post">
                    <input
                      type="hidden"
                      name="operation"
                      value="save-evidence"
                    />
                    <textarea
                      aria-label="Pinterest evidence JSON"
                      name="evidence"
                      rows={12}
                      maxLength={150000}
                      style={{ width: "100%" }}
                      defaultValue={JSON.stringify(state.evidence, null, 2)}
                    />
                    <p>
                      <button disabled={busy}>Save evidence</button>
                    </p>
                  </Form>
                </details>
              </DashboardSection>
            )}
          </details>
        </div>
        <div>
          {" "}
          <DashboardSection heading="Connection and service preferences">
            <p>
              {profile === "premium"
                ? "Review performance, plan content and schedule individually approved Pins."
                : "Prepare your catalog, launch content and a reusable Pinterest handoff."}
            </p>
            <p>
              {state.configured
                ? state.settings.enabled
                  ? "Enabled"
                  : "Ready to enable"
                : "Connection setup pending with your agency"}
              {state.cached ? " · Showing saved deliverables" : ""}
            </p>
            {state.owner && state.configured && (
              <Form method="post">
                <input type="hidden" name="operation" value="activation" />
                <input
                  type="hidden"
                  name="operationKey"
                  value={state.operationKey}
                />
                <p>
                  <label>
                    <input
                      type="checkbox"
                      name="enabled"
                      value="yes"
                      defaultChecked={state.settings.enabled}
                    />{" "}
                    Enable this connection and its store feed
                  </label>
                </p>
                {profile === "premium" && (
                  <p>
                    <label>
                      <input
                        type="checkbox"
                        name="automaticReviews"
                        value="yes"
                        defaultChecked={state.settings.automaticReviews}
                      />{" "}
                      Allow the configured scheduler to run reviews and approved
                      jobs
                    </label>
                  </p>
                )}
                <button disabled={busy}>Save preferences</button>
              </Form>
            )}
            {remote && (
              <p>
                Publishing: {remote.publication_mode} · Service{" "}
                {remote.paused ? "paused" : "ready"}
              </p>
            )}
          </DashboardSection>
        </div>
      </DashboardTasks>
      {result?.result && (
        <DashboardSection heading="Last action result">
          {result.result.report ? (
            <p>Report saved above. Download its files when ready.</p>
          ) : (
            <PinterestEvidenceView value={result.result} />
          )}
        </DashboardSection>
      )}
    </DashboardPage>
  );
}
