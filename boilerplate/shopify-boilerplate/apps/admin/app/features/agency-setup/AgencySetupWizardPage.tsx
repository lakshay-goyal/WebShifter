/** Client setup wizard: per-channel steps with a live checklist. Secrets show only "set • last 4". */
import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { DashboardPage, DashboardSection, DashboardTasks } from "../plugin-dashboard/DashboardLayout";
import { clientPluginTier } from "../plugin-dashboard/plugin-tier";
import type { action, loader } from "./agency-setup-request-handlers.server";
import "./agency-pages.css";

type Hint = { set: true; last4: string; updatedAt: number } | undefined;

function Status({ pass, optional }: { pass: boolean; optional?: boolean }) {
  return (
    <span className={`ag-status ${pass ? "is-pass" : optional ? "is-optional" : "is-fail"}`}>
      {pass ? "Done" : optional ? "Optional" : "To do"}
    </span>
  );
}

function SecretField({
  name,
  label,
  hint,
  envDefault,
  help,
}: {
  name: string;
  label: string;
  hint: Hint;
  envDefault?: boolean;
  help?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type="password"
        autoComplete="off"
        placeholder={hint ? `Set • ${hint.last4 ? `…${hint.last4}` : "hidden"} (leave blank to keep)` : envDefault ? "Using the agency default (leave blank to keep)" : "Not set"}
      />
      <small>
        {hint ? (
          <>
            Stored encrypted. <input type="checkbox" name={`${name}Clear`} value="yes" aria-label={`Clear ${label}`} /> Clear
          </>
        ) : envDefault ? (
          "An agency default from the server environment applies until you save your own."
        ) : (
          help || "Stored encrypted; never shown again after saving."
        )}
      </small>
    </label>
  );
}

const ago = (iso: string | null) => {
  if (!iso) return "never";
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return minutes < 1 ? "just now" : minutes < 120 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
};

export default function AgencySetupWizardPage() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const v = state.email.values as Record<string, string | number>;
  const steps = ["email", "whatsapp", "pinterest", "scheduler"] as const;
  const done = state.checklist.filter((i) => i.done).length;
  const dns = (result?.dns || state.email.dnsCheck) as
    | { domain: string; checkedAt: string; records: { name: string; host: string; pass: boolean; detail: string }[] }
    | null;
  return (
    <DashboardPage
      heading="Agents setup"
      description="Enter your own provider accounts and store settings. Everything is saved for this store only; secrets are encrypted and never shown again."
    >
      {result?.message ? (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "" : "ag-errors"}>
          {result.message}
        </p>
      ) : null}
      {result?.revealed ? (
        <div className="ag-revealed" role="status">
          <strong>{result.revealed.label} (shown once):</strong>{" "}
          <span className="ag-code">{result.revealed.value}</span>
        </div>
      ) : null}
      {result?.authorizeUrl ? (
        <p className="ag-revealed">
          <a href={result.authorizeUrl} target="_top" rel="noopener noreferrer">
            Continue to Pinterest to authorize
          </a>
        </p>
      ) : null}
      {!state.owner ? (
        <p role="status">Only the store owner can change these settings. You can review their status.</p>
      ) : null}
      {!state.encryptionReady ? (
        <p role="alert" className="ag-errors">
          The app server has no AGENCY_SETTINGS_ENCRYPTION_KEY yet, so secrets cannot be saved. Ask your agency to set it.
        </p>
      ) : null}
      <DashboardSection heading={`Checklist: ${done} of ${state.checklist.length} done`}>
        <ul className="ag-checklist">
          {state.checklist.map((item) => (
            <li key={item.id}>
              <Status pass={item.done} optional={item.optional} /> <span>{item.label}</span>{" "}
              <small className="ag-hint">({item.step})</small>
            </li>
          ))}
        </ul>
        <p className="ag-hint">
          Next: import and publish your starter packages in <Link to="/app/agent-packages">Agent packages</Link>, then watch
          results in the <Link to="/app/agents">Agents dashboard</Link>.
        </p>
      </DashboardSection>
      <DashboardTasks
        tasks={steps.map((id) => ({
          id,
          label: id === "email" ? "Email" : id === "whatsapp" ? "WhatsApp" : id === "pinterest" ? "Pinterest" : "Scheduler",
          description:
            id === "email"
              ? "Resend account, sender identity, legal footer, timezone and sending limits."
              : id === "whatsapp"
                ? "Your Meta WhatsApp connection and chatbot settings."
                : id === "pinterest"
                  ? "Connection to your Pinterest agent service and Pinterest authorization."
                  : "The worker calls your scheduler must make, and when they last ran.",
        }))}
      >
        <DashboardSection heading="Email (Resend)">
          <p className="ag-hint">
            Currently applied settings come from{" "}
            {state.email.source === "database" ? "this setup" : state.email.source === "bundle" ? "the published package" : "agency defaults"}.
          </p>
          <Form method="post" className="ag-form">
            <input type="hidden" name="intent" value="save-email" />
            <SecretField name="resendApiKey" label="Resend API key" hint={state.email.secrets.resendApiKey} envDefault={state.email.envDefaults.resendApiKey} help="Starts with re_. Create it in Resend → API keys (sending access)." />
            <SecretField name="webhookSecret" label="Resend webhook signing secret" hint={state.email.secrets.webhookSecret} envDefault={state.email.envDefaults.webhookSecret} help="Starts with whsec_. Create a webhook in Resend pointing at the URL below." />
            <label>
              From name
              <input name="fromName" defaultValue={String(v.fromName || "")} maxLength={200} />
            </label>
            <label>
              From address
              <input name="fromAddress" type="email" defaultValue={String(v.fromAddress || "")} />
            </label>
            <label>
              Reply-to address
              <input name="replyTo" type="email" defaultValue={String(v.replyTo || "")} />
            </label>
            <label>
              Sending domain
              <input name="sendingDomain" defaultValue={String(v.sendingDomain || "")} placeholder="mail.example.com" />
            </label>
            <label>
              Store name
              <input name="storeName" defaultValue={String(v.storeName || "")} />
            </label>
            <label>
              Store URL
              <input name="storeUrl" type="url" defaultValue={String(v.storeUrl || "")} placeholder="https://" />
            </label>
            <label className="ag-wide">
              Postal address (shown in marketing email footers)
              <input name="postalAddress" defaultValue={String(v.postalAddress || "")} maxLength={1000} />
            </label>
            <label>
              Email preferences URL
              <input name="preferencesUrl" type="url" defaultValue={String(v.preferencesUrl || "")} placeholder="https://" />
            </label>
            <label>
              Store timezone
              <input name="timezone" defaultValue={String(v.timezone || "UTC")} />
              <small>IANA name; defaults to your Shopify store timezone{state.facts?.timezone ? ` (${state.facts.timezone})` : ""}.</small>
            </label>
            <label>
              Store currency
              <input name="storeCurrency" defaultValue={String(v.storeCurrency || "")} maxLength={3} />
            </label>
            <label>
              Global cap: marketing emails
              <input name="globalCapCount" type="number" min={0} max={50} defaultValue={Number(v.globalCapCount || 0)} />
              <small>0 turns the cap off.</small>
            </label>
            <label>
              …per days
              <input name="globalCapDays" type="number" min={1} max={30} defaultValue={Number(v.globalCapDays || 7)} />
            </label>
            <label>
              Quiet hours start
              <input name="quietHoursStart" type="time" defaultValue={String(v.quietHoursStart || "")} />
            </label>
            <label>
              Quiet hours end
              <input name="quietHoursEnd" type="time" defaultValue={String(v.quietHoursEnd || "")} />
              <small>Sends due inside quiet hours wait until the end, in the store timezone.</small>
            </label>
            <label>
              Cart/checkout inactivity (seconds)
              <input name="inactivitySeconds" type="number" min={1} max={2592000} defaultValue={Number(v.inactivitySeconds || 3600)} />
            </label>
            <label>
              Open and click tracking
              <select name="trackingEnabled" defaultValue={String(v.trackingEnabled || "")}>
                <option value="">Unknown</option>
                <option value="true">Enabled in Resend</option>
                <option value="false">Disabled in Resend</option>
              </select>
            </label>
            <div className="ag-actions ag-wide">
              <button className="pd-button pd-primary" disabled={busy || !state.owner}>Save email settings</button>
            </div>
          </Form>
          <p>
            Resend webhook URL: <span className="ag-code">{state.email.receiptsUrl}</span>
          </p>
          <h3>Sending domain DNS</h3>
          <Form method="post" className="ag-actions">
            <input type="hidden" name="intent" value="dns-check" />
            <button className="pd-button" disabled={busy || !state.owner}>Check SPF, DKIM and DMARC</button>
          </Form>
          {dns ? (
            <table className="ag-table">
              <caption className="ag-hint">
                {dns.domain}, checked {new Date(dns.checkedAt).toLocaleString()}
              </caption>
              <thead>
                <tr><th>Record</th><th>Host</th><th>Result</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {dns.records.map((r) => (
                  <tr key={r.name}>
                    <td>{r.name}</td>
                    <td className="ag-code">{r.host}</td>
                    <td><span className={`ag-status ${r.pass ? "is-pass" : "is-fail"}`}>{r.pass ? "Pass" : "Fail"}</span></td>
                    <td>{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <h3>Send a test email</h3>
          <Form method="post" className="ag-actions">
            <input type="hidden" name="intent" value="test-email" />
            <label>
              Recipient <input name="to" type="email" defaultValue={state.email.testRecipient} required />
            </label>
            <button className="pd-button" disabled={busy || !state.owner}>Send test email</button>
          </Form>
          <h3>Storefront bridge secret</h3>
          <p className="ag-hint">
            Signed storefront events (login, cart, checkout, product views) need the same secret in the storefront's
            EMAIL_AUTOMATION_BRIDGE_SECRET.{" "}
            {state.email.secrets.bridgeSecret
              ? `Set • …${state.email.secrets.bridgeSecret.last4}.`
              : state.email.envDefaults.bridgeSecret
                ? "An agency default applies."
                : "Not set."}
          </p>
          <Form method="post" className="ag-actions">
            <input type="hidden" name="intent" value="generate-bridge-secret" />
            <button className="pd-button" disabled={busy || !state.owner}>
              {state.email.secrets.bridgeSecret ? "Replace bridge secret" : "Generate bridge secret"}
            </button>
          </Form>
        </DashboardSection>
        <DashboardSection heading="WhatsApp">
          {state.whatsapp.connection ? (
            <table className="ag-table">
              <tbody>
                <tr><th>Phone</th><td>{state.whatsapp.connection.phoneLabel || "Not verified yet"}</td></tr>
                <tr><th>Credentials verified</th><td><Status pass={!!state.whatsapp.connection.verifiedAt} /></td></tr>
                <tr><th>App subscribed</th><td><Status pass={!!state.whatsapp.connection.subscribedAt} /></td></tr>
                <tr><th>Webhook verified</th><td><Status pass={!!state.whatsapp.connection.webhookVerifiedAt} /></td></tr>
                {clientPluginTier !== "premium" ? (
                  <tr><th>Workflow published</th><td><Status pass={state.whatsapp.published} /></td></tr>
                ) : null}
                <tr><th>{clientPluginTier !== "premium" ? "Chatbot sending" : "Sending"}</th><td>{state.whatsapp.connection.active ? "Active" : "Paused"}</td></tr>
                <tr><th>Retention</th><td>{state.whatsapp.connection.retentionDays} days</td></tr>
              </tbody>
            </table>
          ) : (
            <p>No WhatsApp connection yet.</p>
          )}
          <p>
            Webhook callback URL for Meta: <span className="ag-code">{state.whatsapp.webhookUrl}</span>
          </p>
          <p>
            Enter your Meta credentials in{" "}
            <Link to="/app/whatsapp-inbox?view=connection">WhatsApp inbox → Connection &amp; setup</Link>.
            {clientPluginTier !== "premium" ? (
              <>
                {" "}Chatbot business hours, STOP/START wording and order lookup are in the{" "}
                <Link to="/app/whatsapp">WhatsApp chatbot</Link> settings.
              </>
            ) : null}
          </p>
          <h3>Abandoned worker leases</h3>
          {state.whatsapp.leaseExpired.length ? (
            <table className="ag-table">
              <thead><tr><th>Released</th><th>Lease started</th></tr></thead>
              <tbody>
                {state.whatsapp.leaseExpired.map((row) => (
                  <tr key={row.at}>
                    <td>{new Date(row.at).toLocaleString()}</td>
                    <td>{row.acquiredAt ? new Date(row.acquiredAt).toLocaleString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="ag-hint">None. Sends in flight during an abandoned lease are held for review in the inbox.</p>
          )}
        </DashboardSection>
        <DashboardSection heading="Pinterest">
          <p className="ag-hint">
            Status: {state.pinterest.configured ? `connected (${state.pinterest.source === "setup" ? "this setup" : "agency default"})` : "not connected"}.
            {" "}Review Pins and preferences in the{" "}
            <Link to={state.pinterest.workspaceHref}>
              {state.pinterest.profile === "premium" ? "Pinterest Agent Premium" : "Pinterest Agent"} workspace
            </Link>.
          </p>
          <Form method="post" className="ag-form">
            <input type="hidden" name="intent" value="save-pinterest" />
            <label>
              Agent service URL
              <input name="baseUrl" type="url" defaultValue={state.pinterest.settings.baseUrl} placeholder="https://pinterest-agent.example.com" />
            </label>
            <label>
              Tenant ID
              <input name="tenantId" defaultValue={state.pinterest.settings.tenantId} />
            </label>
            <SecretField name="viewerToken" label="Viewer token" hint={state.pinterest.secrets.viewerToken} help="32+ characters, distinct from the others." />
            <SecretField name="operatorToken" label="Operator token" hint={state.pinterest.secrets.operatorToken} />
            <SecretField name="feedToken" label="Feed token" hint={state.pinterest.secrets.feedToken} />
            <label>
              Storefront base URL (headless)
              <input name="storefrontBaseUrl" type="url" defaultValue={state.pinterest.settings.storefrontBaseUrl} placeholder="https://" />
            </label>
            <label>
              Pinterest app ID
              <input name="pinterestAppId" defaultValue={state.pinterest.settings.pinterestAppId} inputMode="numeric" />
              <small>Register {state.pinterest.oauthRedirectUri} as a redirect URI in your Pinterest app.</small>
            </label>
            <div className="ag-actions ag-wide">
              <button className="pd-button pd-primary" disabled={busy || !state.owner}>Save Pinterest connection</button>
            </div>
          </Form>
          <div className="ag-actions">
            <Form method="post">
              <input type="hidden" name="intent" value="pinterest-oauth-start" />
              <button className="pd-button" disabled={busy || !state.owner || !state.pinterest.configured}>Authorize Pinterest</button>
            </Form>
            <Form method="post">
              <input type="hidden" name="intent" value="pinterest-token-health" />
              <button className="pd-button" disabled={busy || !state.pinterest.configured}>Check token health</button>
            </Form>
          </div>
          {state.pinterest.tokenHealth ? (
            <p>
              Token health: <strong>{String((state.pinterest.tokenHealth as { status?: string }).status)}</strong>{" "}
              <small className="ag-hint">checked {new Date(String((state.pinterest.tokenHealth as { checkedAt?: string }).checkedAt)).toLocaleString()}</small>
            </p>
          ) : null}
          <details>
            <summary>Paste an authorization code instead</summary>
            <Form method="post" className="ag-actions">
              <input type="hidden" name="intent" value="pinterest-oauth-code" />
              <label>
                Code <input name="code" autoComplete="off" required />
              </label>
              <label>
                Redirect URI <input name="redirectUri" defaultValue={state.pinterest.oauthRedirectUri} />
              </label>
              <button className="pd-button" disabled={busy || !state.owner}>Send to Pinterest agent</button>
            </Form>
          </details>
        </DashboardSection>
        <DashboardSection heading="Scheduler">
          <p>
            Your scheduler (cron, systemd timer or a hosted cron service) calls these endpoints with{" "}
            <span className="ag-code">Authorization: Bearer &lt;scheduler secret&gt;</span> using POST. The repository ships{" "}
            <span className="ag-code">scripts/agency-scheduler.mjs</span> for this.
          </p>
          <p>
            Scheduler secret:{" "}
            {state.scheduler.secret
              ? `set • …${state.scheduler.secret.last4}`
              : state.scheduler.envDefault
                ? "an agency default from the environment applies"
                : "not set"}
          </p>
          <div className="ag-actions">
            <Form method="post">
              <input type="hidden" name="intent" value="generate-scheduler-secret" />
              <button className="pd-button pd-primary" disabled={busy || !state.owner}>
                {state.scheduler.secret ? "Rotate scheduler secret" : "Generate scheduler secret"}
              </button>
            </Form>
            {state.scheduler.secret ? (
              <Form method="post">
                <input type="hidden" name="intent" value="clear-scheduler-secret" />
                <button className="pd-button" disabled={busy || !state.owner}>Remove secret</button>
              </Form>
            ) : null}
          </div>
          <div className="ag-scroll">
            <table className="ag-table">
              <thead><tr><th>Job</th><th>Frequency</th><th>POST URL</th><th>Last run</th></tr></thead>
              <tbody>
                {state.scheduler.jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{job.label}</td>
                    <td>{job.every}</td>
                    <td className="ag-code">{job.url}</td>
                    <td>{ago(job.lastRun)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardSection>
      </DashboardTasks>
    </DashboardPage>
  );
}
