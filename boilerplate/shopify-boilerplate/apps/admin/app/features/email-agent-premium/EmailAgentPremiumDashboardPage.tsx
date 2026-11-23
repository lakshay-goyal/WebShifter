import {
  DashboardPage,
  DashboardSection,
  DashboardTasks,
} from "../plugin-dashboard/DashboardLayout";
/** Native merchant dashboard for recurring email intelligence and managed campaigns. */
import { Form, Link, useActionData, useLoaderData } from "react-router";
import type {
  loader,
  action,
} from "./premium-dashboard-request-handlers.server";
const formatted = (value: unknown) => JSON.stringify(value, null, 2);
function JsonResult({ value }: { value: unknown }) {
  return (
    <pre
      style={{
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        maxHeight: 420,
        overflow: "auto",
      }}
    >
      {formatted(value)}
    </pre>
  );
}
function MetricGrid({ metrics }: { metrics: Record<string, any> }) {
  const labels: Record<string, string> = {
    attributed_revenue: "Email-attributed revenue",
    net_revenue: "Store net revenue",
    sent: "Marketing submissions",
    delivered: "Observed deliveries",
    click_rate: "Unique click rate",
    bounce_rate: "Bounce rate",
    complaint_rate: "Complaint rate",
    orders: "Store orders",
    repeat_purchase_rate: "Repeat purchase rate",
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
        gap: 12,
        margin: "18px 0",
      }}
    >
      {Object.keys(labels)
        .filter((key) => key in metrics)
        .map((key) => (
          <div
            key={key}
            style={{
              padding: 16,
              border: "1px solid #dce1e5",
              borderRadius: 8,
            }}
          >
            <div>{labels[key]}</div>
            <strong style={{ fontSize: 24 }}>
              {metrics[key] === null
                ? "Unknown"
                : key.endsWith("rate")
                  ? `${(Number(metrics[key]) * 100).toFixed(2)}%`
                  : String(metrics[key])}
            </strong>
          </div>
        ))}
    </div>
  );
}
function OperationsSummary({ operations }: { operations: any }) {
  return (
    <>
      <p>
        <strong>{operations.pending_approvals || 0}</strong> campaigns awaiting
        review · <strong>{operations.drafts || 0}</strong> saved drafts
      </p>
      <ul>
        {Object.entries(operations.outbox || {}).map(([status, count]) => (
          <li key={status}>
            {status.replaceAll("_", " ")}: <strong>{String(count)}</strong>
          </li>
        ))}
      </ul>
      <details>
        <summary>Advanced operational details</summary>
        <JsonResult value={operations} />
      </details>
    </>
  );
}
function PerformanceReport({ report }: { report: any }) {
  const analysis = report.analysis || {},
    insights = report.insights || {};
  return (
    <>
      <h2>Latest performance report</h2>
      <p>
        {insights.summary ||
          "Review measured results for this reporting period."}
      </p>
      <MetricGrid metrics={analysis.metrics || {}} />
      <h3>Deliverability and operational findings</h3>
      <ul>
        {(analysis.findings || []).map((finding: any, index: number) => (
          <li key={index}>
            <strong>{finding.severity}</strong>: {finding.detail}
          </li>
        ))}
      </ul>
      <h3>Recommended experiments and action plan</h3>
      {(insights.hypotheses || []).map((item: any, index: number) => (
        <article key={index}>
          <h4>{item.title}</h4>
          <p>{item.proposed_action}</p>
          <p>
            Confidence: {item.confidence}. Owner: {item.owner}. Measure:{" "}
            {item.primary_metric}. Success: {item.success_criterion}.
          </p>
        </article>
      ))}
      <ul>
        {(insights.next_actions || []).map((item: string, index: number) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
      <h3>Data limits</h3>
      <ul>
        {[...(analysis.limitations || []), ...(insights.limitations || [])].map(
          (item: string, index: number) => (
            <li key={index}>{item}</li>
          ),
        )}
      </ul>
      <details>
        <summary>Advanced report data and evidence</summary>
        <JsonResult value={report} />
      </details>
    </>
  );
}
function AudienceIntelligence({ audience }: { audience: any }) {
  return (
    <>
      <p>
        {(audience.customers || []).length} known customer profiles ·{" "}
        {(audience.products || []).length} catalog variants
      </p>
      <table>
        <caption>Observed customer segments</caption>
        <thead>
          <tr>
            <th scope="col">Segment</th>
            <th scope="col">Customers</th>
            <th scope="col">Basis</th>
          </tr>
        </thead>
        <tbody>
          {(audience.segments || []).map((segment: any) => (
            <tr key={segment.name}>
              <td>{segment.name.replaceAll("_", " ")}</td>
              <td>{segment.customer_ids?.length || segment.count || 0}</td>
              <td>{segment.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Available catalog recommendations</h3>
      <ul>
        {(audience.products || []).map((product: any) => (
          <li key={product.id}>
            {product.title} · {product.currency} {product.price} ·{" "}
            {product.available && product.inventory > 0
              ? "Available"
              : "Availability unverified or unavailable"}
          </li>
        ))}
      </ul>
      <details>
        <summary>
          Advanced customer IDs, recommendations and source limits
        </summary>
        <JsonResult value={audience} />
      </details>
    </>
  );
}
function OperationResult({ value }: { value: any }) {
  return (
    <>
      {Array.isArray(value) ? (
        <ul>
          {value.map((item: any, index: number) => (
            <li key={item.id || index}>
              <strong>
                {String(
                  item.brief?.kind || item.status || "Proposal",
                ).replaceAll("_", " ")}
              </strong>{" "}
              · {(item.customer_ids || []).length} customers
              {item.draft_id ? ` · Draft ${item.draft_id}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {value.status
            ? `Status: ${value.status}`
            : value.winner
              ? `Measured result: ${value.winner}`
              : "Operation result is available for review."}
        </p>
      )}
      <details>
        <summary>Advanced result and evidence</summary>
        <JsonResult value={value} />
      </details>
    </>
  );
}
export default function EmailAgentPremiumDashboardPage() {
  const state = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>();
  const remote = state.remote as any,
    policies = state.policies as any;
  return (
    <DashboardPage heading="Email Agent Premium">
      <DashboardSection heading="Managed email growth">
        <p>
          Daily health checks, weekly analysis, dynamic audiences, managed
          campaigns and measured experiments for this store. AI runs in the
          connected premium service.
        </p>
        {result ? <p role="status">{result.message}</p> : null}
        {state.error ? <p role="alert">{state.error}</p> : null}
        {!state.configured ? (
          <p role="status">
            An owner must configure this installation’s premium service
            connection on the server before enabling the plugin. Provider and
            OpenAI keys remain server-only.
          </p>
        ) : (
          <p>
            Tenant: <strong>{state.connection.tenantId}</strong> · Local bridge:{" "}
            <strong>{state.settings.enabled ? "Enabled" : "Disabled"}</strong>
          </p>
        )}
        <p>
          Transactional notifications remain in the native application. Campaign
          approval and queueing do not bypass consent, quiet hours or delivery
          checks.
        </p>
      </DashboardSection>
      {state.owner && state.configured ? (
        <details>
          <summary>Connection & schedule settings</summary>
          <DashboardSection heading="Connection and schedule ownership">
            <Form method="post">
              <input type="hidden" name="intent" value="activation" />
              <p>
                <label>
                  <input
                    type="checkbox"
                    name="enabled"
                    value="yes"
                    defaultChecked={state.settings.enabled}
                  />{" "}
                  Enable this premium connection
                </label>
              </p>
              <p>
                <label>
                  Schedule owner{" "}
                  <select
                    name="scheduleOwner"
                    defaultValue={state.settings.scheduleOwner}
                  >
                    <option value="python">Premium Python scheduler</option>
                    <option value="plugin">
                      Shopify plugin worker endpoint
                    </option>
                  </select>
                </label>
              </p>
              <p>
                <label>
                  Store timezone{" "}
                  <input
                    name="timezone"
                    defaultValue={state.settings.timezone}
                    required
                  />
                </label>
              </p>
              <fieldset>
                <legend>Plugin-owned jobs</legend>
                <label>
                  <input
                    type="checkbox"
                    name="daily"
                    value="yes"
                    defaultChecked={state.settings.daily}
                  />{" "}
                  Daily diagnostics
                </label>{" "}
                <label>
                  <input
                    type="checkbox"
                    name="weekly"
                    value="yes"
                    defaultChecked={state.settings.weekly}
                  />{" "}
                  Weekly report
                </label>{" "}
                <label>
                  <input
                    type="checkbox"
                    name="monthly"
                    value="yes"
                    defaultChecked={state.settings.monthly}
                  />{" "}
                  Monthly review
                </label>
                <p>
                  <label>
                    <input
                      type="checkbox"
                      name="worker"
                      value="yes"
                      defaultChecked={state.settings.worker}
                    />{" "}
                    Process explicitly approved queued campaigns on worker ticks
                  </label>
                </p>
              </fieldset>
              <p>
                Install one external scheduler only. Plugin-owned jobs run when
                the authenticated worker endpoint is invoked; Shopify does not
                host this cron automatically.
              </p>
              <button type="submit">Save connection preferences</button>
            </Form>
            <p>
              Authenticated snapshot feed:{" "}
              <code style={{ overflowWrap: "anywhere" }}>
                {state.connection.sourceUrl}
              </code>
            </p>
            <p>
              The independent source token is injected by the deployment
              operator. It is never displayed here.
            </p>
          </DashboardSection>
        </details>
      ) : null}
      {state.settings.enabled ? (
        <>
          <DashboardTasks
            tasks={[
              {
                id: "reports",
                label: "Performance",
                description:
                  "See the latest review and request an updated report.",
              },
              {
                id: "campaigns",
                label: "Campaigns",
                description:
                  "Prepare, preview and approve the next customer message.",
              },
              {
                id: "customers",
                label: "Audiences",
                description: "Explore customer groups and recommendations.",
              },
              {
                id: "experiments",
                label: "Experiments",
                description:
                  "Compare a proposed change with a control before scaling it.",
              },
              {
                id: "settings",
                label: "Settings",
                description:
                  "Manage sending policies, provider checks and feedback.",
              },
            ]}
          >
            <div>
              {" "}
              <DashboardSection heading="Performance and reports">
                <Form method="post">
                  <input type="hidden" name="intent" value="review" />
                  <label>
                    Review period{" "}
                    <select name="cadence">
                      <option value="daily">Daily diagnostic</option>
                      <option value="weekly">Weekly analysis</option>
                      <option value="monthly">Monthly strategy</option>
                    </select>
                  </label>{" "}
                  <button>Run review</button>
                </Form>
                <p>
                  Missing tracking remains unknown. Provider acceptance is not
                  delivery; observed opens do not establish human reading time.
                </p>
                {remote?.operations ? (
                  <OperationsSummary operations={remote.operations} />
                ) : (
                  <p>No connected operational results are available.</p>
                )}
                {remote?.latest_report ? (
                  <PerformanceReport report={remote.latest_report} />
                ) : (
                  <p>No completed report yet.</p>
                )}
                <ul>
                  {(remote?.reports || []).map((report: any) => (
                    <li key={report.id}>
                      {report.id} · {report.cadence}
                      {state.owner ? (
                        <Form method="post" style={{ display: "inline" }}>
                          <input
                            type="hidden"
                            name="reportId"
                            value={report.id}
                          />
                          <button name="intent" value="report-send">
                            Email configured report contacts
                          </button>
                        </Form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </DashboardSection>
            </div>
            <div>
              {" "}
              <DashboardSection heading="Adaptive journeys and campaign drafts">
                <Form method="post">
                  <input type="hidden" name="intent" value="journeys" />
                  <label>
                    <input type="checkbox" name="createDrafts" value="yes" />{" "}
                    Compose reviewable drafts from verified journey evidence
                  </label>{" "}
                  <button>Find journey opportunities</button>
                </Form>
                <p>
                  Welcome, post-purchase, browse/cart recovery, cross-sell,
                  replenishment, win-back, loyalty and B2B journeys require
                  their corresponding verified events or facts. These actions do
                  not approve or send.
                </p>
                {state.audience ? (
                  <Form method="post">
                    <input type="hidden" name="intent" value="draft-simple" />
                    <p>
                      <label>
                        Campaign kind{" "}
                        <select name="kind">
                          <option value="newsletter">Newsletter</option>
                          <option value="new_launch">Product launch</option>
                          <option value="cross_sell">
                            Product recommendations
                          </option>
                          <option value="seasonal_campaign">
                            Seasonal campaign
                          </option>
                        </select>
                      </label>
                    </p>
                    <p>
                      <label>
                        Writing objective{" "}
                        <textarea
                          name="objective"
                          rows={3}
                          required
                          style={{
                            display: "block",
                            width: "100%",
                            boxSizing: "border-box",
                          }}
                        />
                      </label>
                    </p>
                    <fieldset>
                      <legend>Consented audience</legend>
                      {(state.audience.customers || [])
                        .filter(
                          (customer: any) =>
                            customer.marketing_consent === true &&
                            !customer.suppressed,
                        )
                        .map((customer: any) => (
                          <label key={customer.id} style={{ display: "block" }}>
                            <input
                              type="checkbox"
                              name="customerIds"
                              value={customer.id}
                            />{" "}
                            {customer.first_name || customer.id}
                          </label>
                        ))}
                    </fieldset>
                    <fieldset>
                      <legend>Verified products</legend>
                      {(state.audience.products || [])
                        .filter(
                          (product: any) =>
                            product.available && product.inventory > 0,
                        )
                        .map((product: any) => (
                          <label key={product.id} style={{ display: "block" }}>
                            <input
                              type="checkbox"
                              name="productIds"
                              value={product.id}
                            />{" "}
                            {product.title} — {product.currency} {product.price}
                          </label>
                        ))}
                    </fieldset>
                    <p>
                      <label>
                        Schedule at (UTC, optional){" "}
                        <input type="datetime-local" name="scheduledAt" />
                      </label>
                    </p>
                    <button>Create reviewable campaign</button>
                  </Form>
                ) : (
                  <p>
                    Refresh audience intelligence above to select consented
                    customers and verified products.
                  </p>
                )}
                <details>
                  <summary>Advanced structured campaign brief</summary>
                  <Form method="post">
                    <input type="hidden" name="intent" value="draft" />
                    <label style={{ display: "block" }}>
                      Campaign brief and audience JSON
                      <textarea
                        name="draft"
                        rows={13}
                        style={{ width: "100%", boxSizing: "border-box" }}
                        required
                        defaultValue={formatted({
                          brief: {
                            kind: "newsletter",
                            objective: "Share approved store information.",
                            segment: "chosen-consented-customers",
                            product_ids: [],
                            verified_facts: {},
                          },
                          customer_ids: [],
                        })}
                      />
                    </label>
                    <p>
                      Use customer and product-variant GIDs from the current
                      audience. Facts must already be approved in the policy
                      settings.
                    </p>
                    <button>Create campaign draft</button>
                  </Form>
                </details>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <caption>Premium campaigns</caption>
                    <thead>
                      <tr>
                        <th scope="col">Draft</th>
                        <th scope="col">Subject / state</th>
                        <th scope="col">Review controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(remote?.campaigns || []).map((draft: any) => (
                        <tr key={draft.id}>
                          <td>{draft.id}</td>
                          <td>
                            {draft.subject ||
                              draft.content?.subject ||
                              draft.brief?.kind}
                            <br />
                            {draft.status}
                          </td>
                          <td>
                            <Form method="post">
                              <input
                                type="hidden"
                                name="draftId"
                                value={draft.id}
                              />
                              <button name="intent" value="preview">
                                Preview
                              </button>{" "}
                              <button name="intent" value="approve">
                                Approve reviewed content
                              </button>{" "}
                              <button name="intent" value="queue">
                                Queue approved campaign
                              </button>{" "}
                              <button name="intent" value="cancel">
                                Cancel
                              </button>
                            </Form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </DashboardSection>
              {result?.preview ? (
                <DashboardSection heading="Campaign preview">
                  <p>{result.preview.subject}</p>
                  <iframe
                    title="Premium campaign preview"
                    sandbox=""
                    srcDoc={result.preview.html}
                    style={{
                      width: "100%",
                      minHeight: 500,
                      border: "1px solid #ccc",
                    }}
                  />
                  <pre style={{ whiteSpace: "pre-wrap" }}>
                    {result.preview.text}
                  </pre>
                </DashboardSection>
              ) : null}
            </div>
            <div>
              {" "}
              <DashboardSection heading="Customers, segments and recommendations">
                <p>
                  <Link to="?view=audience">
                    Refresh current audience intelligence
                  </Link>{" "}
                  · <Link to="?">Return to overview</Link>
                </p>
                <p>
                  Segmentation uses observed purchase history. Predictions,
                  discounts and product benefits are not invented.
                </p>
                {state.audience ? (
                  <AudienceIntelligence audience={state.audience} />
                ) : (
                  <p>
                    Load this store’s current audience to inspect customer IDs,
                    consent, RFM segments and verified product variants before
                    drafting.
                  </p>
                )}
              </DashboardSection>
            </div>
            <div>
              {" "}
              <DashboardSection heading="Controlled experiments">
                <p>
                  Declare the control, variant, customer audience, observation
                  window and primary metric. Holdouts are assigned by the
                  service and are never queued. Approve each generated draft
                  before queueing the experiment.
                </p>
                <Form method="post">
                  <input
                    type="hidden"
                    name="intent"
                    value="experiment-create"
                  />
                  <label>
                    Experiment specification JSON
                    <textarea
                      name="experiment"
                      rows={10}
                      style={{
                        display: "block",
                        width: "100%",
                        boxSizing: "border-box",
                      }}
                      required
                      placeholder='{"experiment_id":"subject-test-1","control_brief":{...},"variant_brief":{...},"customer_ids":[...],"start":"ISO timestamp","end":"ISO timestamp"}'
                    />
                  </label>
                  <button>Create experiment plan</button>
                </Form>
                {(remote?.experiments || []).map((experiment: any) => (
                  <details key={experiment.experiment_id || experiment.id}>
                    <summary>
                      {experiment.experiment_id || experiment.id} ·{" "}
                      {experiment.status}
                    </summary>
                    <p>
                      Experiment state: {experiment.status || "Prepared"}.
                      Review arm drafts individually; holdouts receive no
                      message.
                    </p>
                    <details>
                      <summary>
                        Advanced immutable experiment specification
                      </summary>
                      <JsonResult value={experiment} />
                    </details>
                    <Form method="post">
                      <input
                        type="hidden"
                        name="experimentId"
                        value={experiment.experiment_id || experiment.id}
                      />
                      <button name="intent" value="experiment-queue">
                        Queue approved experiment arms
                      </button>{" "}
                      <button name="intent" value="experiment-evaluate">
                        Evaluate measured outcomes
                      </button>
                    </Form>
                  </details>
                ))}
              </DashboardSection>
            </div>
            <div>
              {" "}
              <DashboardSection heading="Feedback synchronization">
                <p>
                  Sync premium opt-outs, bounces and complaints into native
                  email suppression. Premium message/event history is retained
                  in a separate namespace and excluded from the outbound source
                  feed to prevent duplicate analytics.
                </p>
                <Form method="post">
                  <button name="intent" value="sync">
                    Synchronize feedback now
                  </button>
                </Form>
              </DashboardSection>
              {state.owner ? (
                <>
                  <DashboardSection heading="Brand, calendar and sending policy">
                    <p>
                      Owner-only settings control approved business facts,
                      campaign calendar dates, quiet hours, limits, report
                      contacts and AI allowances. A settings change invalidates
                      existing campaign approvals. Sources and credentials are
                      configured on the server.
                    </p>
                    {policies ? (
                      <Form method="post">
                        <input type="hidden" name="intent" value="policies" />
                        <input
                          type="hidden"
                          name="revision"
                          value={policies.revision}
                        />
                        <label>
                          Persisted premium settings JSON
                          <textarea
                            key={policies.revision}
                            name="policies"
                            rows={18}
                            style={{
                              display: "block",
                              width: "100%",
                              boxSizing: "border-box",
                            }}
                            defaultValue={formatted(policies.settings)}
                          />
                        </label>
                        <button>Save and validate policy settings</button>
                      </Form>
                    ) : (
                      <p>Current policy settings are unavailable.</p>
                    )}
                    <Form method="post">
                      <button name="intent" value="pause">
                        Pause remote premium processing
                      </button>{" "}
                      <button name="intent" value="resume">
                        Resume service with live sending disabled
                      </button>
                    </Form>
                  </DashboardSection>
                  <DashboardSection heading="Sender authentication audit">
                    <Form method="post">
                      <input type="hidden" name="intent" value="sender-audit" />
                      <p>
                        <label>
                          Provider domain ID <input name="domainId" required />
                        </label>
                      </p>
                      <p>
                        <label>
                          Verified sender domain{" "}
                          <input name="domain" required />
                        </label>
                      </p>
                      <button>Read sender authentication evidence</button>
                    </Form>
                    <p>
                      SPF and DKIM use provider evidence. DMARC remains unknown
                      until independently verified.
                    </p>
                  </DashboardSection>
                  <DashboardSection heading="Premium privacy erasure">
                    <Form method="post">
                      <input type="hidden" name="intent" value="privacy" />
                      <label>
                        Customer GID <input name="customerId" required />
                      </label>
                      <p>
                        <label>
                          <input
                            type="checkbox"
                            name="confirmed"
                            value="yes"
                            required
                          />{" "}
                          I authorize erasing this customer’s premium data.
                        </label>
                      </p>
                      <button>Queue privacy erasure</button>
                    </Form>
                    <p>
                      The privacy worker retries idempotent erasure.
                      Source-platform and provider retention remain separate
                      responsibilities.
                    </p>
                  </DashboardSection>
                </>
              ) : null}
            </div>
          </DashboardTasks>
          {result?.result ? (
            <DashboardSection heading="Operation result">
              <OperationResult value={result.result} />
            </DashboardSection>
          ) : null}
        </>
      ) : null}
    </DashboardPage>
  );
}
