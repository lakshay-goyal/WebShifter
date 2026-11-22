import type {
  action,
  loader,
} from "./whatsapp-support-dashboard-request-handlers.server";
/** Connect the client WhatsApp workflow editor, inbox, connection setup and reviewed campaign forms. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import type { WhatsAppChatbotWorkflowPackage } from "./whatsapp-chatbot-workflow-engine.mjs";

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
    <s-page heading="WhatsApp support">
      {result ? (
        <p role={result.ok ? "status" : "alert"}>{result.message}</p>
      ) : null}
      {state.owner ? (
        <s-section heading="Connect your WhatsApp Business account">
          <details open={!setup}>
            <summary>
              {setup
                ? `Manage connection ${connection?.phoneLabel ?? ""}`
                : "Set up your client-owned connection"}
            </summary>
            <p>
              Use your own Meta app, registered Cloud API number and system-user
              token with WhatsApp management and messaging permissions. A
              personal WhatsApp login cannot connect here.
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
                        setup?.[key] ?? (key === "apiVersion" ? "v27.0" : "")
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
                    placeholder={setup ? "Leave blank to keep saved token" : ""}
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
                  Token and app secret are stored encrypted and never returned
                  to this page. Saving credentials pauses the bot and resets
                  connection checks.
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
        </s-section>
      ) : null}
      <s-section heading="Design and publish your chatbot">
        <p>
          Save a draft before publishing. Publishing creates a new version for
          new conversations; active conversations keep their existing version.
          Outbound campaigns use the separate approved-template composer below.
        </p>
        <Form method="post" encType="multipart/form-data">
          <input type="hidden" name="intent" value="save" />
          <input type="hidden" name="etag" value={state.draft?.etag ?? ""} />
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
              Import the runtime bundle exported from whatsapp_agent to begin
              editing.
            </p>
          )}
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
          <button type="submit">Save draft</button>
        </Form>
        <Form method="post">
          <input type="hidden" name="etag" value={state.draft?.etag ?? ""} />
          <button name="intent" value="publish" disabled={!state.draft}>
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
      </s-section>
      <s-section heading="Conversations and support queries">
        <Link to="/app/marketing">
          Customer history and button/path reports
        </Link>
        <p>
          <Link to={`?page=${Math.max(0, state.page - 1)}`}>
            Previous conversations
          </Link>{" "}
          · <Link to={`?page=${state.page + 1}`}>Next conversations</Link>
        </p>
        <ul>
          {state.conversations.map((row) => (
            <li key={row.id}>
              <Link
                to={`?page=${state.page}&conversation=${encodeURIComponent(row.id)}`}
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
                  <time>{new Date(row.value.occurredAt).toISOString()}</time>
                  <p
                    style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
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
                to={`?conversation=${encodeURIComponent(state.conversation.id)}&messagePage=${Math.max(0, state.messagePage - 1)}`}
              >
                Newer messages
              </Link>{" "}
              ·{" "}
              <Link
                to={`?conversation=${encodeURIComponent(state.conversation.id)}&messagePage=${state.messagePage + 1}`}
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
      </s-section>
      <s-section heading="WhatsApp marketing campaigns">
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
            Header text parameter (optional) <input name="headerParameter" />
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
      </s-section>
      {state.locked ? (
        <s-section heading="Worker recovery">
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
        </s-section>
      ) : null}
    </s-page>
  );
}
