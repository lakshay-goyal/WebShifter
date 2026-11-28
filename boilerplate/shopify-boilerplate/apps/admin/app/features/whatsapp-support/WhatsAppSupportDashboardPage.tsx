import {
  DashboardPage,
  DashboardSection,
  DashboardTasks,
} from "../plugin-dashboard/DashboardLayout";
import type {
  action,
  loader,
} from "./whatsapp-support-dashboard-request-handlers.server";
/** Connect the client WhatsApp workflow editor, inbox, connection setup and reviewed campaign forms. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import type {
  WhatsAppChatbotWorkflowPackage,
  WhatsAppRuntimeSettings,
} from "./whatsapp-chatbot-workflow-engine.mjs";
import {
  WHATSAPP_SETTINGS_WEEK_DAYS,
  formatWhatsAppBusinessHoursRanges,
} from "./whatsapp-runtime-settings-form";

function WhatsAppWorkflowEditorHost({
  bundle,
  onChange,
}: {
  bundle: WhatsAppChatbotWorkflowPackage;
  onChange: (value: WhatsAppChatbotWorkflowPackage) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      editor: { destroy(): void } | undefined;
    void import("./whatsapp-chatbot-visual-workflow-editor.mjs").then(
      ({ mountWhatsAppChatbotWorkflowEditor }) => {
        if (!disposed && root.current)
          editor = mountWhatsAppChatbotWorkflowEditor(
            root.current,
            bundle,
            onChange,
          );
      },
    );
    return () => {
      disposed = true;
      editor?.destroy();
    };
  }, [bundle, onChange]);
  return <div ref={root} aria-label="WhatsApp workflow editor" />;
}
function WhatsAppRuntimeSettingsSection({
  settings,
}: {
  settings: WhatsAppRuntimeSettings;
}) {
  const hours = settings.business_hours;
  const field = { display: "block", width: "100%" } as const;
  return (
    <DashboardSection heading="Chatbot hours, opt-out and order lookup">
      <p>
        These settings apply to every published workflow. Handoffs outside
        business hours go to the workflow&apos;s after-hours step; idle chats
        go to its timeout step.
      </p>
      <Form method="post">
        <input type="hidden" name="intent" value="runtime-settings" />
        <label>
          <input
            type="checkbox"
            name="alwaysOpen"
            value="yes"
            defaultChecked={!hours}
          />{" "}
          Always open (no business hours)
        </label>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))",
            gap: 12,
            marginTop: 12,
          }}
        >
          <label>
            Timezone (IANA, for example Asia/Kolkata)
            <input
              name="timezone"
              defaultValue={hours?.timezone ?? "UTC"}
              style={field}
            />
          </label>
          {WHATSAPP_SETTINGS_WEEK_DAYS.map(([day, label]) => (
            <label key={day}>
              {label} hours (blank = closed)
              <input
                name={`hours_${day}`}
                placeholder="09:00-18:00"
                defaultValue={formatWhatsAppBusinessHoursRanges(
                  hours?.weekly[day],
                )}
                style={field}
              />
            </label>
          ))}
          <label>
            Inactivity timeout (minutes, 0 = off)
            <input
              type="number"
              name="sessionTimeoutMinutes"
              min="0"
              max="1380"
              defaultValue={settings.session_timeout_minutes}
              style={field}
            />
          </label>
          <label>
            Store name used in messages
            <input
              name="storeName"
              maxLength={100}
              defaultValue={settings.store_name}
              style={field}
            />
          </label>
          <label>
            Re-subscribe keywords (comma separated)
            <input
              name="startKeywords"
              defaultValue={settings.start_keywords.join(", ")}
              required
              style={field}
            />
          </label>
        </div>
        <label style={{ display: "block", marginTop: 12 }}>
          STOP confirmation (blank uses the workflow&apos;s stop message)
          <textarea
            name="stopConfirmation"
            maxLength={1024}
            rows={2}
            defaultValue={settings.stop_confirmation}
            style={field}
          />
        </label>
        <p>
          <label>
            <input
              type="checkbox"
              name="orderLookupEnabled"
              value="yes"
              defaultChecked={settings.order_lookup_enabled}
            />{" "}
            Let customers check an order by number. The order&apos;s phone or
            email must match the customer. Requires the read_orders permission.
          </label>
        </p>
        <button type="submit">Save chatbot settings</button>
      </Form>
    </DashboardSection>
  );
}
export default function WhatsAppSupportDashboardPage() {
  const state = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>();
  const [payload, setPayload] = useState("");
  const onChange = useCallback(
    (bundle: WhatsAppChatbotWorkflowPackage) =>
      setPayload(JSON.stringify(bundle)),
    [],
  );
  const setup = state.setup,
    connection = state.connection;
  return (
    <DashboardPage
      heading="WhatsApp support"
      description="Shape the customer journey, help from your inbox and keep your team in control."
    >
      {result ? (
        <p role={result.ok ? "status" : "alert"}>{result.message}</p>
      ) : null}
      <DashboardTasks
        defaultTask={state.conversation ? "inbox" : "workflow"}
        tasks={[
          {
            id: "workflow",
            label: "Workflow",
            description:
              "Build and preview the conversation. Save your draft before publishing a new version.",
          },
          {
            id: "inbox",
            label: "Inbox",
            description:
              "Read conversations, take over from the bot and help customers.",
          },
          {
            id: "campaigns",
            label: "Campaigns",
            description:
              "Prepare outreach with approved templates and recorded customer consent.",
          },
          {
            id: "connection",
            label: "Connection & setup",
            description:
              "Connect your Meta account and manage credentials, callbacks and retention.",
          },
        ]}
      >
        <div>
          {" "}
          <DashboardSection heading="Design and publish your chatbot">
            <p>
              Save a draft before publishing. Publishing creates a new version
              for new conversations; active conversations keep their existing
              version. Outbound campaigns use the separate approved-template
              composer below.
            </p>
            <Form method="post" encType="multipart/form-data">
              <input type="hidden" name="intent" value="save" />
              <input
                type="hidden"
                name="etag"
                value={state.draft?.etag ?? ""}
              />
              <input
                type="hidden"
                name="payload"
                value={payload || JSON.stringify(state.draft?.bundle ?? {})}
                readOnly
              />
              {state.draft ? (
                <WhatsAppWorkflowEditorHost
                  key={state.draft.etag}
                  bundle={state.draft.bundle as WhatsAppChatbotWorkflowPackage}
                  onChange={onChange}
                />
              ) : (
                <p>
                  Import the runtime bundle exported from whatsapp_agent to
                  begin editing.
                </p>
              )}
              <details>
                <summary>Import or replace workflow</summary>
                <p>
                  <label>
                    Import a runtime bundle{" "}
                    <input
                      type="file"
                      name="bundleFile"
                      accept="application/json,.json"
                    />
                  </label>
                </p>
              </details>
              <button type="submit">Save draft</button>
            </Form>
            <Form method="post">
              <input
                type="hidden"
                name="etag"
                value={state.draft?.etag ?? ""}
              />
              <button
                name="intent"
                value="publish"
                disabled={
                  !state.draft ||
                  (!!payload && payload !== JSON.stringify(state.draft.bundle))
                }
              >
                Publish saved draft
              </button>{" "}
              <button
                name="intent"
                value={connection?.active ? "pause" : "activate"}
              >
                {connection?.active ? "Pause chatbot" : "Activate chatbot"}
              </button>
            </Form>
            <p>
              Published version: {state.published?.id ?? "none"}. Chatbot:{" "}
              {connection?.active ? "active" : "paused"}.
            </p>
          </DashboardSection>
        </div>
        <div>
          {" "}
          <DashboardSection heading="Conversations and support queries">
            <Link to="/app/marketing">
              Customer history and button/path reports
            </Link>
            <p>
              <Link to={`?view=inbox&page=${Math.max(0, state.page - 1)}`}>
                Previous conversations
              </Link>{" "}
              ·{" "}
              <Link to={`?view=inbox&page=${state.page + 1}`}>
                Next conversations
              </Link>
            </p>
            <ul>
              {state.conversations.map((row) => (
                <li key={row.id}>
                  <Link
                    to={`?view=inbox&page=${state.page}&conversation=${encodeURIComponent(row.id)}`}
                  >
                    {row.value.contact}
                  </Link>{" "}
                  — {row.value.status}{" "}
                  {row.value.assignedTo
                    ? `(assigned to ${row.value.assignedTo})`
                    : ""}
                </li>
              ))}
            </ul>
            {state.conversation ? (
              <>
                <h3>{state.conversation.contact}</h3>
                <p>
                  Status: {state.conversation.status} · Workflow:{" "}
                  {state.conversation.revision}
                </p>
                <Form method="post">
                  <input
                    type="hidden"
                    name="conversationId"
                    value={state.conversation.id}
                  />
                  <button name="intent" value="takeover">
                    Take over
                  </button>{" "}
                  <button name="intent" value="resolve">
                    Resolve
                  </button>{" "}
                  <button name="intent" value="resume">
                    Resume bot at main menu
                  </button>
                  <p>
                    <label>
                      Human reply or resolution note
                      <textarea
                        name="text"
                        rows={3}
                        maxLength={4096}
                        style={{ display: "block", width: "100%" }}
                      />
                    </label>
                  </p>
                  <button name="intent" value="reply">
                    Queue human reply
                  </button>
                </Form>
                <ol>
                  {[...state.messages].reverse().map((row) => (
                    <li key={row.id}>
                      <strong>{row.value.actor}</strong>{" "}
                      <time>
                        {new Date(row.value.occurredAt).toISOString()}
                      </time>
                      <p
                        style={{
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {row.value.body}
                      </p>
                      {row.value.metadata ? (
                        <details>
                          <summary>Interaction details</summary>
                          <pre style={{ whiteSpace: "pre-wrap" }}>
                            {JSON.stringify(row.value.metadata, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                      <small>
                        {row.value.status}
                        {row.value.error ? ` — ${row.value.error}` : ""}
                      </small>
                    </li>
                  ))}
                </ol>
                <p>
                  <Link
                    to={`?view=inbox&conversation=${encodeURIComponent(state.conversation.id)}&messagePage=${Math.max(0, state.messagePage - 1)}`}
                  >
                    Newer messages
                  </Link>{" "}
                  ·{" "}
                  <Link
                    to={`?view=inbox&conversation=${encodeURIComponent(state.conversation.id)}&messagePage=${state.messagePage + 1}`}
                  >
                    Older messages
                  </Link>
                </p>
                <details>
                  <summary>
                    Captured support queries (same page as messages)
                  </summary>
                  <ul>
                    {state.queries.map((row) => (
                      <li key={row.id}>
                        {row.value.text} — {row.value.status}
                      </li>
                    ))}
                  </ul>
                </details>
                <p>
                  <a
                    href={`/app/whatsapp-export?conversation=${encodeURIComponent(state.conversation.id)}`}
                  >
                    Export this conversation
                  </a>
                </p>
                <Form method="post">
                  <input
                    type="hidden"
                    name="conversationId"
                    value={state.conversation.id}
                  />
                  <p>
                    <label>
                      <input
                        type="checkbox"
                        name="eraseConfirmed"
                        value="yes"
                        required
                      />{" "}
                      Erase this conversation and its stored history.
                    </label>
                  </p>
                  <button name="intent" value="erase">
                    Erase conversation
                  </button>
                </Form>
              </>
            ) : (
              <p>
                No conversations yet. New inbound messages appear after webhook
                setup.
              </p>
            )}
          </DashboardSection>
        </div>
        <div>
          {" "}
          <DashboardSection heading="WhatsApp marketing campaigns">
            <p>
              Use an approved Meta text template and recorded WhatsApp marketing
              consent. Review the rendered message before queuing. Each campaign
              supports up to 100 existing contacts; provider charges apply.
            </p>
            <Form method="post">
              <label>
                Conversation ID <input name="conversationId" required />
              </label>
              <p>
                <label>
                  Consent evidence{" "}
                  <textarea name="evidence" required maxLength={1000} />
                </label>
              </p>
              <label>
                <input type="checkbox" name="optedIn" value="yes" /> Customer
                explicitly opted into WhatsApp marketing
              </label>{" "}
              <button name="intent" value="consent">
                Save consent record
              </button>
            </Form>
            <Form method="post">
              <label>
                Approved template name <input name="templateName" required />
              </label>{" "}
              <label>
                Language <input name="language" defaultValue="en_US" required />
              </label>
              <p>
                <label>
                  Message values, one per line in template order{" "}
                  <textarea
                    name="bodyParameters"
                    placeholder={"First value\nSecond value"}
                  />
                </label>
              </p>
              <label>
                Header text parameter (optional){" "}
                <input name="headerParameter" />
              </label>
              <p>
                <label>
                  Recipient conversation IDs (one per line){" "}
                  <textarea name="recipients" required />
                </label>
              </p>
              <button name="intent" value="review-campaign">
                Review approved campaign
              </button>
            </Form>
            {state.reviews.map((r: any) => (
              <details key={r.id}>
                <summary>
                  {r.template.name} · {r.recipients.length} recipients
                </summary>
                <pre style={{ whiteSpace: "pre-wrap" }}>{r.body}</pre>
                <p>Recipients: {r.recipients.join(", ")}</p>
                <Form method="post">
                  <input type="hidden" name="reviewId" value={r.id} />
                  <button name="intent" value="queue-campaign">
                    Confirm and queue this reviewed campaign
                  </button>
                </Form>
              </details>
            ))}
            {state.campaigns.map((c: any) => (
              <div key={c.id}>
                {c.template.name} · {c.active ? "queued/active" : "paused"}
                <Form method="post">
                  <input type="hidden" name="reviewId" value={c.id} />
                  <button name="intent" value="pause-campaign">
                    Pause remaining sends
                  </button>
                </Form>
              </div>
            ))}
          </DashboardSection>
        </div>
        <div>
          {" "}
          {state.owner ? (
            <DashboardSection heading="Connect your WhatsApp Business account">
              <details open={!setup}>
                <summary>
                  {setup
                    ? `Manage connection ${connection?.phoneLabel ?? ""}`
                    : "Set up your client-owned connection"}
                </summary>
                <p>
                  Use your own Meta app, registered Cloud API number and
                  system-user token with WhatsApp management and messaging
                  permissions. A personal WhatsApp login cannot connect here.
                </p>
                <Form method="post" autoComplete="off">
                  <input type="hidden" name="intent" value="connection" />
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
                      gap: 12,
                    }}
                  >
                    {(
                      [
                        ["appId", "Meta app ID"],
                        ["wabaId", "WhatsApp account ID"],
                        ["phoneId", "Phone-number ID"],
                        ["apiVersion", "Graph API version"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key}>
                        {label}
                        <input
                          name={key}
                          defaultValue={
                            setup?.[key] ??
                            (key === "apiVersion" ? "v27.0" : "")
                          }
                          required
                          style={{ display: "block", width: "100%" }}
                        />
                      </label>
                    ))}
                    <label>
                      System-user access token
                      <input
                        type="password"
                        name="token"
                        autoComplete="new-password"
                        placeholder={
                          setup ? "Leave blank to keep saved token" : ""
                        }
                        required={!setup}
                        style={{ display: "block", width: "100%" }}
                      />
                    </label>
                    <label>
                      Meta app secret
                      <input
                        type="password"
                        name="appSecret"
                        autoComplete="new-password"
                        placeholder={
                          setup ? "Leave blank to keep saved secret" : ""
                        }
                        required={!setup}
                        style={{ display: "block", width: "100%" }}
                      />
                    </label>
                    <label>
                      History retention (days)
                      <input
                        type="number"
                        name="retentionDays"
                        min="1"
                        max="3650"
                        defaultValue={connection?.retentionDays ?? 90}
                        required
                      />
                    </label>
                  </div>
                  <p>
                    <label>
                      <input
                        type="checkbox"
                        name="retentionConfirmed"
                        value="yes"
                        required
                      />{" "}
                      This retention period matches our privacy policy.
                    </label>
                  </p>
                  <button type="submit">Save connection securely</button>
                </Form>
                {setup ? (
                  <>
                    <p>
                      Token and app secret are stored encrypted and never
                      returned to this page. Saving credentials pauses the bot
                      and resets connection checks.
                    </p>
                    <p>
                      Callback URL: <code>{state.webhook}</code>
                    </p>
                    <p>
                      Webhook verify token: <code>{setup.verifyToken}</code>
                    </p>
                    <p>
                      In your dedicated Meta app, set this callback and verify
                      token, then subscribe to the messages webhook field.
                    </p>
                    <Form method="post">
                      <button name="intent" value="verify">
                        Verify credentials and number
                      </button>{" "}
                      <button name="intent" value="subscribe">
                        Subscribe this app to the account
                      </button>{" "}
                      <button name="intent" value="disconnect">
                        Disconnect and remove saved credentials
                      </button>
                    </Form>
                  </>
                ) : null}
              </details>
              <p>
                Credentials: {connection?.verifiedAt ? "verified" : "pending"} ·
                Account subscription:{" "}
                {connection?.subscribedAt ? "confirmed" : "pending"} · Callback:{" "}
                {connection?.webhookVerifiedAt ? "verified" : "pending"}
              </p>
            </DashboardSection>
          ) : null}
          {state.owner ? (
            <WhatsAppRuntimeSettingsSection settings={state.runtimeSettings} />
          ) : null}
        </div>
      </DashboardTasks>
      {state.locked ? (
        <DashboardSection heading="Worker recovery">
          <Form method="post">
            <p>
              <label>
                <input
                  type="checkbox"
                  name="recoveryConfirmed"
                  value="yes"
                  required
                />{" "}
                The previous worker is stopped and I checked uncertain sends in
                Meta.
              </label>
            </p>
            <button name="intent" value="recover">
              Hold uncertain sends and release lock
            </button>
          </Form>
        </DashboardSection>
      ) : null}
    </DashboardPage>
  );
}
