import { Form, Link, useActionData, useLoaderData, useLocation, useNavigation } from "react-router";
import { DashboardPage, DashboardSection, DashboardTasks } from "../plugin-dashboard/DashboardLayout";
import "../agency-setup/agency-pages.css";
import type { action, loader } from "./agents-dashboard-request-handlers.server";
import { BarChart, LineChart } from "./AgentsDashboardCharts";

const TASKS = [
  { id: "overview", label: "Overview", description: "Status, activity, revenue and open problems for every agent." },
  { id: "email", label: "Email", description: "Workflow and step performance, the send queue and stuck jobs." },
  { id: "whatsapp", label: "WhatsApp", description: "Conversations, containment, handoffs, response time and drop-off by node." },
  { id: "pinterest", label: "Pinterest", description: "Published pins, engagement and connection health." },
  { id: "timeline", label: "Customer timeline", description: "Everything the agents did for one customer, across channels." },
  { id: "health", label: "Health", description: "Worker heartbeats, recent errors and scheduled job state." },
] as const;
const COLORS = { a: "#2c6ecb", b: "#008060", c: "#b98900" };

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(1)}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("en-US"));
const duration = (ms: number | null) =>
  ms === null ? "—" : ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3_600_000 ? `${(ms / 60_000).toFixed(1)} min` : `${(ms / 3_600_000).toFixed(1)} h`;

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="ag-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function AgentsDashboardPage() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const location = useLocation();
  const tz = state.timezone;
  const when = (iso: string | null | undefined) => {
    if (!iso) return "never";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
    } catch {
      return iso;
    }
  };
  const money = (v: number) => {
    const currency = state.overview.currency;
    try {
      return currency ? new Intl.NumberFormat("en-US", { style: "currency", currency }).format(v) : v.toFixed(2);
    } catch {
      return v.toFixed(2);
    }
  };
  /** Keep the embedded-app query (host, shop) when changing dashboard parameters. */
  const href = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries(changes)) value === null ? params.delete(key) : params.set(key, value);
    return `${location.pathname}?${params.toString()}`;
  };
  const csv = (tab: string) => href({ export: "csv", tab, range: String(state.range) });
  const CsvLink = ({ tab }: { tab: string }) => (
    <a className="pd-button" href={csv(tab)} download>
      Download CSV
    </a>
  );
  const { overview, email, whatsapp, pinterest, timeline, health } = state;

  return (
    <DashboardPage
      heading="Agents"
      description={`How your email, WhatsApp and Pinterest agents are performing. Dates and days are in the store timezone (${tz}).`}
    >
      <nav className="ag-toolbar" aria-label="Date range">
        {[7, 30, 90].map((range) => (
          <Link
            key={range}
            className={`pd-button${state.range === range ? " pd-primary" : ""}`}
            aria-current={state.range === range ? "page" : undefined}
            to={href({ range: String(range), export: null, tab: null })}
          >
            Last {range} days
          </Link>
        ))}
        <span className="ag-hint">Updated {when(state.generatedAt)}</span>
      </nav>
      {result?.message ? (
        <p role="status" className={result.ok ? "ag-hint" : "ag-errors"}>
          {result.message}
        </p>
      ) : null}
      <DashboardTasks tasks={TASKS}>
        {/* ---------------------------------------------------------------- overview */}
        <DashboardSection heading="Overview">
          <div className="ag-kpis">
            <Kpi label={`Attributed revenue, ${state.range} days`} value={money(overview.totalRevenue)} />
            <Kpi label="Open errors (7 days + stuck email jobs)" value={num(overview.rows.reduce((a, r) => a + r.openErrors, 0))} />
          </div>
          <div className="ag-scroll">
            <table className="ag-table">
              <thead>
                <tr>
                  <th scope="col">Agent</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last activity</th>
                  <th scope="col">Package revision</th>
                  <th scope="col" className="ag-num">7 days</th>
                  <th scope="col" className="ag-num">30 days</th>
                  <th scope="col" className="ag-num">Revenue ({state.range} d)</th>
                  <th scope="col" className="ag-num">Open errors</th>
                </tr>
              </thead>
              <tbody>
                {overview.rows.map((row) => (
                  <tr key={row.agent}>
                    <th scope="row">{row.label}</th>
                    <td>
                      <span className={`ag-status ${row.status === "active" ? "is-pass" : row.status === "paused" ? "is-optional" : "is-fail"}`}>
                        {row.status}
                      </span>
                    </td>
                    <td>{when(row.lastActivityAt)}</td>
                    <td>{row.packageRevision ?? "—"}</td>
                    <td className="ag-num">
                      {num(row.interactions7)} <small className="ag-hint">{row.interactionsLabel}</small>
                    </td>
                    <td className="ag-num">{num(row.interactions30)}</td>
                    <td className="ag-num">{money(row.revenue)}</td>
                    <td className="ag-num">{num(row.openErrors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ag-actions">
            <CsvLink tab="overview" />
          </p>
        </DashboardSection>

        {/* ---------------------------------------------------------------- email */}
        <DashboardSection heading="Email">
          <div className="ag-kpis">
            {Object.entries(email.queueDepth).map(([status, count]) => (
              <Kpi key={status} label={`Queue: ${status}`} value={num(count)} />
            ))}
          </div>
          <BarChart
            title={`Emails sent, unique opens and clicks per day, last ${state.range} days`}
            days={email.series.days}
            series={[
              { label: "Sent", values: email.series.sent, color: COLORS.a },
              { label: "Opened", values: email.series.opened, color: COLORS.b },
              { label: "Clicked", values: email.series.clicked, color: COLORS.c },
            ]}
          />
          <h3>By step</h3>
          <p className="ag-hint">Rates are over emails sent; opens and clicks count each message once.</p>
          <div className="ag-scroll">
            <table className="ag-table">
              <thead>
                <tr>
                  <th scope="col">Workflow</th>
                  <th scope="col">Step</th>
                  <th scope="col" className="ag-num">Sent</th>
                  <th scope="col" className="ag-num">Delivered</th>
                  <th scope="col" className="ag-num">Open</th>
                  <th scope="col" className="ag-num">Click</th>
                  <th scope="col" className="ag-num">Unsubscribe</th>
                  <th scope="col" className="ag-num">Bounce</th>
                  <th scope="col" className="ag-num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {email.workflows.length === 0 ? (
                  <tr>
                    <td colSpan={9}>No email activity in this range.</td>
                  </tr>
                ) : null}
                {email.workflows.map((wf) => [
                  <tr key={wf.workflowId}>
                    <th scope="row">{wf.workflowId}</th>
                    <td><strong>All steps</strong></td>
                    <td className="ag-num">{num(wf.sent)}</td>
                    <td className="ag-num">{pct(wf.deliveryRate)}</td>
                    <td className="ag-num">{pct(wf.openRate)}</td>
                    <td className="ag-num">{pct(wf.clickRate)}</td>
                    <td className="ag-num">{pct(wf.unsubscribeRate)}</td>
                    <td className="ag-num">{pct(wf.bounceRate)}</td>
                    <td className="ag-num">{money(wf.revenue)}</td>
                  </tr>,
                  ...email.steps
                    .filter((s) => s.workflowId === wf.workflowId)
                    .map((s) => (
                      <tr key={`${s.workflowId}:${s.stepId}`}>
                        <td />
                        <td>{s.stepId}</td>
                        <td className="ag-num">{num(s.sent)}</td>
                        <td className="ag-num">{pct(s.deliveryRate)}</td>
                        <td className="ag-num">{pct(s.openRate)}</td>
                        <td className="ag-num">{pct(s.clickRate)}</td>
                        <td className="ag-num">{pct(s.unsubscribeRate)}</td>
                        <td className="ag-num">{pct(s.bounceRate)}</td>
                        <td className="ag-num">{money(s.revenue)}</td>
                      </tr>
                    )),
                ])}
              </tbody>
            </table>
          </div>
          <p className="ag-actions">
            <CsvLink tab="email" />
          </p>
          <h3>Held and expired jobs</h3>
          {email.stuckJobs.length === 0 ? (
            <p className="ag-hint">No held or expired email jobs.</p>
          ) : (
            <Form method="post">
              <input type="hidden" name="intent" value="requeue" />
              <div className="ag-scroll">
                <table className="ag-table">
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="ag-hint">Select</span>
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col">Workflow</th>
                      <th scope="col">Step</th>
                      <th scope="col">Due</th>
                      <th scope="col">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {email.stuckJobs.map((job) => (
                      <tr key={job.id}>
                        <td>
                          <input
                            type="checkbox"
                            name="jobId"
                            value={job.id}
                            aria-label={`Re-queue ${job.workflowId} ${job.stepId} due ${when(job.dueAt)}`}
                          />
                        </td>
                        <td>
                          <span className="ag-status is-fail">{job.status}</span>
                        </td>
                        <td>{job.workflowId}</td>
                        <td>{job.stepId}</td>
                        <td>{when(job.dueAt)}</td>
                        <td>{job.error ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ag-actions">
                <button className="pd-button pd-primary" disabled={busy}>
                  Re-queue selected
                </button>
                <span className="ag-hint">Re-queued jobs are sent on the next worker run.</span>
              </div>
            </Form>
          )}
        </DashboardSection>

        {/* ---------------------------------------------------------------- whatsapp */}
        <DashboardSection heading="WhatsApp">
          <div className="ag-kpis">
            <Kpi label="Conversations" value={num(whatsapp.conversations)} />
            <Kpi label="Messages in / out" value={`${num(whatsapp.messagesIn)} / ${num(whatsapp.messagesOut)}`} />
            <Kpi label="Containment (contained / resolved)" value={pct(whatsapp.containmentRate)} />
            <Kpi label="Handoff rate" value={pct(whatsapp.handoffRate)} />
            <Kpi label="Median first response" value={duration(whatsapp.medianFirstResponseMs)} />
            <Kpi label="Opt-outs" value={num(whatsapp.optOuts)} />
            <Kpi label="Window expiries" value={num(whatsapp.windowExpired)} />
          </div>
          <LineChart
            title={`WhatsApp conversations per day, last ${state.range} days`}
            days={whatsapp.series.days}
            series={[{ label: "Conversations", values: whatsapp.series.conversations, color: COLORS.b }]}
          />
          <BarChart
            title={`WhatsApp messages in and out per day, last ${state.range} days`}
            days={whatsapp.series.days}
            series={[
              { label: "Messages in", values: whatsapp.series.messagesIn, color: COLORS.a },
              { label: "Messages out", values: whatsapp.series.messagesOut, color: COLORS.c },
            ]}
          />
          <h3>Drop-off by node</h3>
          <p className="ag-hint">Drop-off is the share of conversations whose last visited node was this one.</p>
          <div className="ag-scroll">
            <table className="ag-table">
              <thead>
                <tr>
                  <th scope="col">Node</th>
                  <th scope="col" className="ag-num">Entered</th>
                  <th scope="col" className="ag-num">Ended here</th>
                  <th scope="col" className="ag-num">Drop-off</th>
                </tr>
              </thead>
              <tbody>
                {whatsapp.nodes.length === 0 ? (
                  <tr>
                    <td colSpan={4}>No conversations in this range.</td>
                  </tr>
                ) : null}
                {whatsapp.nodes.map((n) => (
                  <tr key={n.node}>
                    <th scope="row">{n.node}</th>
                    <td className="ag-num">{num(n.entered)}</td>
                    <td className="ag-num">{num(n.lastNodeConversations)}</td>
                    <td className="ag-num">{pct(n.dropOffRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ag-actions">
            <CsvLink tab="whatsapp" />
          </p>
        </DashboardSection>

        {/* ---------------------------------------------------------------- pinterest */}
        <DashboardSection heading="Pinterest">
          <div className="ag-kpis">
            <Kpi label="Published pins" value={num(pinterest.published ?? pinterest.pinsPublished)} />
            <Kpi label="Pending pins" value={num(pinterest.pending)} />
            <Kpi label="Impressions" value={num(pinterest.impressions)} />
            <Kpi label="Saves" value={num(pinterest.saves)} />
            <Kpi label="Outbound clicks" value={num(pinterest.outboundClicks)} />
            <Kpi label="Rate-limit hits" value={num(pinterest.rateLimited)} />
          </div>
          <p>
            Token health:{" "}
            {pinterest.tokenHealth ? (
              <>
                <span className={`ag-status ${/^(ok|healthy|valid|active)$/i.test(pinterest.tokenHealth.status) ? "is-pass" : "is-fail"}`}>
                  {pinterest.tokenHealth.status}
                </span>{" "}
                <small className="ag-hint">
                  {pinterest.tokenHealth.expiresAt ? `expires ${when(pinterest.tokenHealth.expiresAt)}, ` : ""}
                  checked {when(pinterest.tokenHealth.checkedAt)}
                </small>
              </>
            ) : (
              <span className="ag-hint">not checked yet (check it on the Setup page)</span>
            )}
          </p>
          {pinterest.cachedAt ? <p className="ag-hint">Pin counts from the Pinterest dashboard cached {when(pinterest.cachedAt)}.</p> : null}
          <LineChart
            title={`Pinterest impressions, saves and outbound clicks per day, last ${state.range} days`}
            days={pinterest.series.days}
            series={[
              { label: "Impressions", values: pinterest.series.impressions, color: COLORS.a },
              { label: "Saves", values: pinterest.series.saves, color: COLORS.b },
              { label: "Outbound clicks", values: pinterest.series.clicks, color: COLORS.c },
            ]}
          />
          <p className="ag-actions">
            <CsvLink tab="pinterest" />
          </p>
        </DashboardSection>

        {/* ---------------------------------------------------------------- timeline */}
        <DashboardSection heading="Customer timeline">
          <Form method="get" className="ag-form" role="search">
            {[...new URLSearchParams(location.search).entries()]
              .filter(([key]) => !["email", "phone", "customer", "view", "export", "tab"].includes(key))
              .map(([key, value]) => (
                <input key={key} type="hidden" name={key} value={value} />
              ))}
            <input type="hidden" name="view" value="timeline" />
            <label>
              Email
              <input type="email" name="email" defaultValue={timeline.query.email} autoComplete="off" />
            </label>
            <label>
              Phone
              <input type="tel" name="phone" defaultValue={timeline.query.phone} autoComplete="off" />
            </label>
            <label>
              Shopify customer ID <small>optional, e.g. gid://shopify/Customer/123</small>
              <input name="customer" defaultValue={timeline.query.customer} autoComplete="off" />
            </label>
            <div className="ag-actions ag-wide">
              <button className="pd-button pd-primary" disabled={busy}>
                Search
              </button>
            </div>
          </Form>
          {!timeline.searched ? (
            <p className="ag-hint">Enter an email, phone number or customer ID to see that customer's agent history.</p>
          ) : timeline.events.length === 0 ? (
            <p>No agent activity for this customer.</p>
          ) : (
            <>
              {timeline.orders.length ? (
                <>
                  <h3>Linked orders</h3>
                  <ul>
                    {timeline.orders.map((o) => (
                      <li key={o.id}>
                        {o.orderId} — {o.revenue ?? 0} {o.currency ?? ""} via {o.agent} ({when(o.occurredAt)})
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {timeline.truncated ? <p className="ag-hint">Showing the latest 500 events.</p> : null}
              <div className="ag-scroll">
                <table className="ag-table">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Agent</th>
                      <th scope="col">Event</th>
                      <th scope="col">Workflow / step</th>
                      <th scope="col">Order</th>
                      <th scope="col">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timeline.events.map((e) => (
                      <tr key={e.id}>
                        <td>{when(e.occurredAt)}</td>
                        <td>{e.agent}</td>
                        <td>{e.type}</td>
                        <td>{[e.workflowId, e.stepId].filter(Boolean).join(" / ") || "—"}</td>
                        <td>{e.orderId ?? "—"}</td>
                        <td>{e.detail || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="ag-actions">
                <CsvLink tab="timeline" />
              </p>
            </>
          )}
        </DashboardSection>

        {/* ---------------------------------------------------------------- health */}
        <DashboardSection heading="Health">
          <div className="ag-kpis">
            <Kpi label="Last metrics rollup" value={when(health.lastRollupAt)} />
            <Kpi label="Pinterest event cursor" value={health.pinterestCursor === null ? "—" : String(health.pinterestCursor)} />
            <Kpi label="Pinterest last pull" value={when(health.pinterestPulledAt)} />
          </div>
          <h3>Worker heartbeats</h3>
          {health.heartbeats.length === 0 ? (
            <p className="ag-hint">No worker has reported yet. Check that the scheduler is running.</p>
          ) : (
            <table className="ag-table">
              <thead>
                <tr>
                  <th scope="col">Agent</th>
                  <th scope="col">Mode</th>
                  <th scope="col">Last heartbeat</th>
                </tr>
              </thead>
              <tbody>
                {health.heartbeats.map((b) => (
                  <tr key={`${b.agent}:${b.mode}`}>
                    <td>{b.agent}</td>
                    <td>{b.mode}</td>
                    <td>{when(b.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3>Recent errors</h3>
          {health.errors.length === 0 ? (
            <p className="ag-hint">No errors recorded.</p>
          ) : (
            <div className="ag-scroll">
              <table className="ag-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Agent</th>
                    <th scope="col">Code</th>
                    <th scope="col">Message</th>
                    <th scope="col">Workflow / step</th>
                  </tr>
                </thead>
                <tbody>
                  {health.errors.map((e) => (
                    <tr key={e.id}>
                      <td>{when(e.at)}</td>
                      <td>{e.agent}</td>
                      <td>{e.code ?? "—"}</td>
                      <td>{e.message ?? "—"}</td>
                      <td>{[e.workflowId, e.stepId].filter(Boolean).join(" / ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardSection>
      </DashboardTasks>
    </DashboardPage>
  );
}
