import {
  recordConsent,
  reviewCampaign,
} from "../lib/whatsapp/campaigns.server";
import { queueCampaign } from "../lib/whatsapp/service.server";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Form,
  Link,
  data,
  useActionData,
  useLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { authenticate } from "../shopify.server";
import { requireMarketingAccess, sameOrigin } from "../lib/marketing.server";
import { requireSettingsOwner } from "../lib/settings.server";
import { WhatsAppStore, locked } from "../lib/whatsapp/store.server";
import {
  credentialsFrom,
  decrypt,
  graph,
  verifyCredentials,
  type Connection,
} from "../lib/whatsapp/provider.server";
import {
  audit,
  saveConnection,
  saveDraft,
  publish,
  setActive,
  chatAction,
  eraseConversation,
  recover,
  disconnect,
  type Draft,
  type Chat,
  type ChatMessage,
} from "../lib/whatsapp/service.server";
import type { Bundle } from "../lib/whatsapp/core.mjs";

function Editor({
  bundle,
  onChange,
}: {
  bundle: Bundle;
  onChange: (value: Bundle) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      editor: { destroy(): void } | undefined;
    void import("../lib/whatsapp/editor.mjs").then(({ mountEditor }) => {
      if (!disposed && root.current)
        editor = mountEditor(root.current, bundle, onChange);
    });
    return () => {
      disposed = true;
      editor?.destroy();
    };
  }, [bundle, onChange]);
  return <div ref={root} aria-label="WhatsApp workflow editor" />;
}
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  const store = new WhatsAppStore(session.shop),
    url = new URL(request.url);
  const connection = await store.get<Connection>("connection"),
    credentials = connection
      ? decrypt(connection.credentials, session.shop)
      : null;
  const draft = await store.get<Draft>("draft"),
    published = await store.get<{ id: string }>("published");
  const page = Math.max(
      0,
      Math.min(10000, Number(url.searchParams.get("page")) || 0),
    ),
    messagePage = Math.max(
      0,
      Math.min(10000, Number(url.searchParams.get("messagePage")) || 0),
    );
  const conversations = await store.list<Chat>(
      "conversation",
      undefined,
      30,
      page * 30,
    ),
    selected = url.searchParams.get("conversation") ?? conversations[0]?.id;
  const conversation = selected ? await store.get<Chat>(selected) : null;
  if (selected && !selected.startsWith("conversation:"))
    throw new Response("Invalid conversation", { status: 400 });
  const messages = conversation
      ? await store.list<ChatMessage>(
          "message",
          conversation.id,
          50,
          messagePage * 50,
        )
      : [],
    queries = conversation
      ? await store.list<{ text: string; status: string; resolution: string }>(
          "query",
          conversation.id,
          50,
          messagePage * 50,
        )
      : [];
  return data(
    {
      reviews: (await store.list<any>("campaign-review", undefined, 10)).map(
        (r) => r.value,
      ),
      campaigns: (await store.list<any>("campaign", undefined, 20)).map(
        (r) => r.value,
      ),
      draft,
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
      published,
      page,
      messagePage,
      conversations,
      conversation,
      messages,
      queries,
      locked: !!(await store.get("lock")),
      connection: connection
        ? {
            active: connection.active,
            verifiedAt: connection.verifiedAt,
            webhookVerifiedAt: connection.webhookVerifiedAt,
            subscribedAt: connection.subscribedAt,
            retentionDays: connection.retentionDays,
            phoneLabel: connection.phoneLabel,
          }
        : null,
      setup:
        credentials && session.onlineAccessInfo?.associated_user.account_owner
          ? {
              appId: credentials.appId,
              wabaId: credentials.wabaId,
              phoneId: credentials.phoneId,
              apiVersion: credentials.apiVersion,
              verifyToken: credentials.verifyToken,
            }
          : null,
      webhook: `${process.env.SHOPIFY_APP_URL?.replace(/\/$/, "") ?? ""}/api/whatsapp/${session.shop}`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  sameOrigin(request);
  if (Number(request.headers.get("content-length") ?? 0) > 3_000_000)
    return data({ ok: false, message: "Upload exceeds 3 MB" }, { status: 413 });
  const store = new WhatsAppStore(session.shop),
    form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (
    ["connection", "verify", "subscribe", "disconnect", "recover"].includes(
      intent,
    )
  )
    requireSettingsOwner(session);
  try {
    if (intent === "consent")
      await recordConsent(
        store,
        String(form.get("conversationId") || ""),
        form.get("optedIn") === "yes",
        String(form.get("evidence") || ""),
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "review-campaign")
      await reviewCampaign(
        store,
        {
          name: String(form.get("templateName") || ""),
          language: String(form.get("language") || ""),
          body: String(form.get("bodyParameters") || "").split(/\r?\n/).map(value => value.trim()).filter(Boolean),
          header: String(form.get("headerParameter") || ""),
          recipients: String(form.get("recipients") || "")
            .split(/\s+/)
            .filter(Boolean),
        },
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "queue-campaign")
      await queueCampaign(
        store,
        String(form.get("reviewId") || ""),
        String(session.onlineAccessInfo?.associated_user.id || "owner"),
      );
    else if (intent === "pause-campaign")
      await locked(store, async () => {
        const id = String(form.get("reviewId") || ""),
          campaign = await store.get<any>(`campaign:${id}`);
        if (!campaign) throw Error("Campaign not found");
        await store.put(`campaign:${id}`, "campaign", "", {
          ...campaign,
          active: false,
        });
      });
    else if (intent === "connection") {
      if (form.get("retentionConfirmed") !== "yes")
        throw new Error(
          "Confirm that the selected retention period matches your privacy policy",
        );
      const old = await store.get<Connection>("connection");
      const credentials = credentialsFrom(
        form,
        old ? decrypt(old.credentials, session.shop) : undefined,
      );
      await saveConnection(
        store,
        session.shop,
        credentials,
        Number(form.get("retentionDays")),
      );
    } else if (intent === "verify" || intent === "subscribe")
      await locked(store, async () => {
        const connection = await store.get<Connection>("connection");
        if (!connection) throw new Error("Save the connection first");
        const credentials = decrypt(connection.credentials, session.shop);
        if (intent === "verify") {
          connection.phoneLabel = await verifyCredentials(credentials);
          connection.verifiedAt = Date.now();
        } else {
          if (!connection.verifiedAt)
            throw new Error("Verify credentials first");
          const result = await graph(
            credentials,
            `${credentials.wabaId}/subscribed_apps`,
            "POST",
          );
          if (result.success !== true)
            throw new Error("Meta did not confirm the subscription");
          connection.subscribedAt = Date.now();
        }
        await store.put("connection", "connection", "", connection);
        await audit(store, `connection.${intent}`, "owner");
      });
    else if (intent === "save") {
      const file = form.get("bundleFile");
      if (file instanceof File && file.size > 2_000_000)
        throw new Error("Choose a bundle below 2 MB");
      const source =
        file instanceof File && file.size > 0
          ? await file.text()
          : String(form.get("payload") ?? "");
      await saveDraft(
        store,
        JSON.parse(source),
        String(form.get("etag") ?? ""),
      );
    } else if (intent === "publish")
      await publish(store, String(form.get("etag") ?? ""));
    else if (intent === "activate" || intent === "pause") {
      if (
        intent === "activate" &&
        !/^https:\/\//.test(process.env.SHOPIFY_APP_URL ?? "")
      )
        throw new Error(
          "Configure a public HTTPS SHOPIFY_APP_URL before activation",
        );
      if (
        intent === "activate" &&
        ((process.env.WHATSAPP_WORKER_SECRET ?? "").length < 24 ||
          process.env.WHATSAPP_SHOP !== session.shop)
      )
        throw new Error(
          "Configure the worker secret, matching WHATSAPP_SHOP and scheduler",
        );
      await setActive(store, intent === "activate");
    } else if (intent === "disconnect") {
      await disconnect(store);
    } else if (["takeover", "resolve", "resume", "reply"].includes(intent))
      await chatAction(
        store,
        String(form.get("conversationId") ?? ""),
        intent,
        String(session.onlineAccessInfo?.associated_user.id ?? "owner"),
        String(form.get("text") ?? ""),
      );
    else if (intent === "erase") {
      if (form.get("eraseConfirmed") !== "yes")
        throw new Error(
          "Confirm erasure of this conversation and its messages",
        );
      await eraseConversation(store, String(form.get("conversationId") ?? ""));
    } else if (intent === "recover") {
      if (form.get("recoveryConfirmed") !== "yes")
        throw new Error(
          "Confirm the previous worker is stopped and delivery was checked",
        );
      await recover(store);
    } else throw new Error("Unknown WhatsApp action");
    return data({
      ok: true,
      message: "Saved. The dashboard shows the current stored state.",
    });
  } catch (error) {
    return data(
      { ok: false, message: (error as Error).message },
      { status: 400 },
    );
  }
}
export default function WhatsApp() {
  const state = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>();
  const [payload, setPayload] = useState("");
  const onChange = useCallback(
    (bundle: Bundle) => setPayload(JSON.stringify(bundle)),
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
            <Editor
              key={state.draft.etag}
              bundle={state.draft.bundle as Bundle}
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
              <textarea name="bodyParameters" placeholder={"First value\nSecond value"} />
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
