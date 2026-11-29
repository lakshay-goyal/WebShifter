import {
  DashboardPage,
  DashboardSection,
} from "../plugin-dashboard/DashboardLayout";
import type {
  action,
  loader,
} from "./marketing-history-dashboard-request-handlers.server";
/** Display customer histories, queries and reports; handle authorized export, linking, staff, retention and erasure actions. */
import { Form, Link, useActionData, useLoaderData } from "react-router";
// Reports use the store timezone (filters.timezone), never UTC-only day boundaries.
let reportTimezone = "UTC";
const zonedDay = (v: number) => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: reportTimezone }).format(new Date(v));
  } catch {
    return new Date(v).toISOString().slice(0, 10);
  }
};
const formatMarketingTimestamp = (v: number | null) => {
  if (!v) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: reportTimezone,
      dateStyle: "medium",
      timeStyle: "medium",
    }).format(new Date(v));
  } catch {
    return new Date(v).toISOString();
  }
};
const formatElapsedEmailEngagementTime = (v: number | null) =>
  v === null
    ? "Unknown"
    : `${Math.floor(v / 3600)}h ${Math.floor((v % 3600) / 60)}m`;
export default function MarketingHistoryDashboardPage() {
  const state = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>();
  reportTimezone = state.filters.timezone || "UTC";
  const query = (updates: Record<string, string>) => {
    const p = new URLSearchParams({
      from: zonedDay(state.filters.from),
      to: zonedDay(state.filters.to),
      customer: state.filters.customer,
      workflow: state.filters.workflow,
      page: String(state.filters.page),
      ...updates,
    });
    return `?${p}`;
  };
  return (
    <DashboardPage heading="Customer marketing history">
      <DashboardSection>
        <p>
          Review email engagement and WhatsApp selections by customer and
          campaign. Dates use the store timezone ({state.filters.timezone}). Opens and clicks are observed events and can
          include automated activity.
        </p>
        {result ? <p role="status">{result.message}</p> : null}
        {!state.providerReady ? (
          <p role="status">
            Email event collection needs the deployment’s Resend webhook signing
            secret and callback setup.
          </p>
        ) : null}
        <Form method="get">
          <label>
            From{" "}
            <input
              type="date"
              name="from"
              defaultValue={zonedDay(state.filters.from)}
            />
          </label>{" "}
          <label>
            To{" "}
            <input
              type="date"
              name="to"
              defaultValue={zonedDay(state.filters.to)}
            />
          </label>
          <p>
            <label>
              Customer GID{" "}
              <input name="customer" defaultValue={state.filters.customer} />
            </label>{" "}
            <label>
              Workflow ID{" "}
              <input name="workflow" defaultValue={state.filters.workflow} />
            </label>{" "}
            <button>Filter</button>
          </p>
        </Form>
        <p>
          {Object.entries(state.counts).map(([k, v]) => (
            <span key={k} style={{ display: "inline-block", marginRight: 18 }}>
              {k}: <strong>{v}</strong>
            </span>
          ))}
        </p>
        <p>
          Counts describe messages created in the selected range. Opened/clicked
          counts are unique messages with observed activity, across their
          retained lifetime.
        </p>
        <a href={query({ export: "yes" })}>
          Export all matching messages and events
        </a>
      </DashboardSection>
      <DashboardSection heading="Email customer history">
        <div style={{ overflowX: "auto" }}>
          <table>
            <caption>50 messages per page</caption>
            <thead>
              <tr>
                {[
                  "Customer",
                  "Workflow / template",
                  "Subject / status",
                  "Sent",
                  "First observed open",
                  "Without observed open",
                  "Clicks",
                ].map((t) => (
                  <th scope="col" key={t}>
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.messages.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link to={query({ customer: m.customerId, page: "0" })}>
                      {m.customerId}
                    </Link>
                    <br />
                    {m.to}
                  </td>
                  <td>
                    {m.workflowId}
                    <br />
                    {m.templateId}
                  </td>
                  <td>
                    <Link to={query({ message: m.id })}>{m.subject}</Link>
                    <br />
                    {m.status}
                  </td>
                  <td>{formatMarketingTimestamp(m.sentAt)}</td>
                  <td>
                    {formatMarketingTimestamp(m.firstOpenedAt)}
                    <br />
                    {m.firstObservedOpenSeconds === null
                      ? ""
                      : formatElapsedEmailEngagementTime(
                          m.firstObservedOpenSeconds,
                        )}
                  </td>
                  <td>
                    {m.noObservedOpenSeconds === null
                      ? "—"
                      : `No observed open after ${formatElapsedEmailEngagementTime(m.noObservedOpenSeconds)}`}
                    <br />
                    Tracking: {m.tracking}
                  </td>
                  <td>{m.clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          <Link
            to={query({ page: String(Math.max(0, state.filters.page - 1)) })}
          >
            Previous
          </Link>{" "}
          ·{" "}
          <Link to={query({ page: String(state.filters.page + 1) })}>Next</Link>
        </p>
        <p>
          Reading duration: unavailable in ordinary email clients. Missing open
          events do not prove an email is unread.
        </p>
        {state.chosen ? (
          <details open>
            <summary>
              {state.chosen.subject} — retained message and event timeline
            </summary>
            <p>
              Customer: {state.chosen.customerId} · Revision:{" "}
              {state.chosen.revision}
            </p>
            <pre style={{ whiteSpace: "pre-wrap" }}>{state.chosen.text}</pre>
            <ol>
              {state.events.map((e: any, i: number) => (
                <li key={e.id || i}>
                  {formatMarketingTimestamp(e.at)} · {e.type}
                  {e.link ? ` · ${e.link}` : ""}
                </li>
              ))}
            </ol>
            <p>
              Latest 50 events shown; the export includes all retained events.
            </p>
          </details>
        ) : null}
      </DashboardSection>
      <DashboardSection heading="Incoming email queries">
        <p>
          Requires a Resend receiving domain. Sender addresses are unverified
          identities; incoming mail does not authenticate a customer.
        </p>
        {state.incoming.map((m: any) => (
          <details key={m.key}>
            <summary>
              {m.from} · {m.subject} · {m.status}
            </summary>
            <p>{formatMarketingTimestamp(m.at)}</p>
            <pre style={{ whiteSpace: "pre-wrap" }}>
              {m.text || String(m.html || "").replace(/<[^>]*>/g, " ")}
            </pre>
            {m.bodyTruncated ? (
              <p>Body exceeds the retained size limit.</p>
            ) : null}
            <ul>
              {m.attachments.map((a: any, i: number) => (
                <li key={i}>
                  {a.filename} ({a.content_type})
                </li>
              ))}
            </ul>
            <Form method="post">
              <input type="hidden" name="incomingId" value={m.key} />
              <button name="intent" value="retry-incoming">
                Retry content retrieval
              </button>
            </Form>
            <Form method="post">
              <input type="hidden" name="incomingId" value={m.key} />
              <label>
                Customer GID <input name="customerId" required />
              </label>
              <label>
                <input type="checkbox" name="verified" value="yes" required /> I
                verified this sender’s customer identity.
              </label>
              <button name="intent" value="link-incoming">
                Associate query with customer
              </button>
            </Form>
            <Form method="post">
              <input type="hidden" name="incomingId" value={m.key} />
              <label>
                <input type="checkbox" name="confirmed" value="yes" required />{" "}
                Erase this incoming query
              </label>
              <button name="intent" value="erase-incoming">
                Erase query
              </button>
            </Form>
          </details>
        ))}
        <p>
          Uses the history page controls; incoming queries remain separate until
          customer identity is verified.
        </p>
      </DashboardSection>
      <DashboardSection heading="Campaign performance">
        <table>
          <thead>
            <tr>
              <th scope="col">Workflow</th>
              <th scope="col">Messages</th>
              <th scope="col">Observed opens</th>
              <th scope="col">Observed clicks</th>
            </tr>
          </thead>
          <tbody>
            {state.campaigns.map((c) => (
              <tr key={c.workflow}>
                <td>{c.workflow}</td>
                <td>{c.total}</td>
                <td>{c.opened}</td>
                <td>{c.clicked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DashboardSection>
      <DashboardSection heading="WhatsApp buttons and conversation paths">
        <p>
          WhatsApp uses the same date/customer filters; the email workflow
          filter applies only to email. Historical selections recorded before
          this update may be unavailable.
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Source step</th>
              <th scope="col">Option</th>
              <th scope="col">Accepted</th>
              <th scope="col">Selections</th>
            </tr>
          </thead>
          <tbody>
            {state.buttons.map((b, i) => (
              <tr key={i}>
                <td>{b.node}</td>
                <td>
                  {b.label} ({b.optionId || "unknown"})
                </td>
                <td>{b.accepted ? "yes" : "no"}</td>
                <td>{b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul>
          {state.paths.map((p, i) => (
            <li key={i}>
              {p.source || "Start"} → {p.destination}: {p.count}
            </li>
          ))}
        </ul>
        {state.links.map((l) => (
          <p key={l.conversationId}>
            <Link
              to={`/app/whatsapp-inbox?conversation=${encodeURIComponent(l.conversationId)}`}
            >
              {l.conversationId}
            </Link>{" "}
            →{" "}
            <Link to={query({ customer: l.customerId, page: "0" })}>
              {l.customerId}
            </Link>{" "}
            ({l.method})
          </p>
        ))}
        <Form method="post">
          <label>
            Conversation ID <input name="conversationId" required />
          </label>{" "}
          <label>
            Customer GID <input name="customerId" />
          </label>
          <p>
            <label>
              <input type="checkbox" name="verified" value="yes" /> I verified
              that this WhatsApp contact owns this customer account.
            </label>
          </p>
          <button name="intent" value="link">
            Link customer
          </button>{" "}
          <button name="intent" value="unlink">
            Unlink
          </button>
        </Form>
      </DashboardSection>
      {state.owner ? (
        <DashboardSection heading="Access and retention">
          <p>
            Grant marketing access to selected staff user IDs. Staff must also
            have access to this app in Shopify.
          </p>
          <Form method="post">
            <label>
              Staff user ID <input name="userId" required />
            </label>{" "}
            <button name="intent" value="grant">
              Grant access
            </button>{" "}
            <button name="intent" value="revoke">
              Revoke access
            </button>
          </Form>
          <ul>
            {state.grants.map((g) => (
              <li key={g.userId}>{g.userId}</li>
            ))}
          </ul>
          <Form method="post">
            <label>
              Email history retention (days){" "}
              <input
                type="number"
                name="retentionDays"
                min="1"
                max="3650"
                defaultValue={state.settings?.retentionDays || 365}
              />
            </label>
            <p>
              <label>
                <input
                  type="checkbox"
                  name="nativeSync"
                  value="yes"
                  defaultChecked={state.settings?.nativeSync}
                />{" "}
                Mirror customer engagement summaries into Shopify customer
                records
              </label>
            </p>{" "}
            <button name="intent" value="settings">
              Save retention
            </button>
          </Form>
        </DashboardSection>
      ) : null}
      <DashboardSection heading="Shopify customer summaries">
        <p>
          Detailed histories stay in this app’s database. Summaries can be
          mirrored to the app-owned customer metafield after deploying its
          definition and granting write_customers.
        </p>
        <Form method="post">
          <label>
            Customer GID <input name="customerId" required />
          </label>{" "}
          <button name="intent" value="sync-native">
            Refresh Shopify customer summary
          </button>
        </Form>
      </DashboardSection>
      <DashboardSection heading="Customer email history erasure">
        <Form method="post">
          <label>
            Customer GID <input name="customerId" required />
          </label>
          <p>
            <label>
              <input type="checkbox" name="confirmed" value="yes" required />{" "}
              Erase retained email content and engagement history for this
              customer.
            </label>
          </p>
          <button name="intent" value="erase">
            Erase email history
          </button>
        </Form>
      </DashboardSection>
    </DashboardPage>
  );
}
