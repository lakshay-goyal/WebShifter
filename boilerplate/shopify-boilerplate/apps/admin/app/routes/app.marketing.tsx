import { syncNative } from "../lib/marketing-native.server";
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
import { requireSettingsOwner } from "../lib/settings.server";
import {
  EmailLedger,
  requireMarketingAccess,
  sameOrigin,
} from "../lib/marketing.server";
import { MarketingStore } from "../lib/marketing-store.server";
import { WhatsAppStore } from "../lib/whatsapp/store.server";
import {
  marketingReport,
  reportFilter,
  emailRows,
  incomingRows,
} from "../lib/marketing-report.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  const url = new URL(request.url),
    filters = reportFilter(url);
  if (url.searchParams.get("export") === "yes") {
    const store = new MarketingStore(session.shop);
    async function* records() {
      for (let offset = 0; ; offset += 100) {
        const rows = await emailRows(session.shop, filters, offset, 100);
        for (const row of rows) {
          yield JSON.stringify({ type: "message", value: row }) + "\n";
          for (let page = 0; ; page += 1000) {
            const events = await store.list("event", row.id, 1000, page);
            for (const e of events)
              yield JSON.stringify({
                type: "event",
                messageId: row.id,
                value: e.value,
              }) + "\n";
            if (events.length < 1000) break;
          }
        }
        if (rows.length < 100) break;
      }
      for (let offset = 0; ; offset += 1000) {
        const rows = await incomingRows(session.shop, filters, offset, 1000);
        for (const row of rows)
          if (
            row.value.receivedAt >= filters.from &&
            row.value.receivedAt <= filters.to
          )
            yield JSON.stringify({ type: "incoming", value: row.value }) + "\n";
        if (rows.length < 1000) break;
      }
    }
    const iterator = records();
    return new Response(
      new ReadableStream({
        async pull(controller) {
          try {
            const next = await iterator.next();
            if (next.done) controller.close();
            else controller.enqueue(new TextEncoder().encode(next.value));
          } catch (error) {
            controller.error(error);
          }
        },
        async cancel() {
          await iterator.return();
        },
      }),
      {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Content-Disposition":
            "attachment; filename=marketing-history.ndjson",
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
  const report = await marketingReport(
    session.shop,
    filters,
    url.searchParams.get("message") || "",
  );
  return data(
    {
      ...report,
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
      settings: await new MarketingStore(session.shop).get<{
        retentionDays: number;
        nativeSync?: boolean;
      }>("settings"),
      providerReady: !!process.env.EMAIL_AUTOMATION_WEBHOOK_SECRET,
      incoming: (await incomingRows(session.shop, filters, filters.page * 50)).map((r) => ({ key: r.id, ...r.value })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session, admin } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  sameOrigin(request);
  const form = await request.formData(),
    intent = String(form.get("intent") || ""),
    store = new MarketingStore(session.shop);
  try {
    if (["grant", "revoke", "settings"].includes(intent)) {
      requireSettingsOwner(session);
      if (intent === "settings") {
        const retentionDays = Number(form.get("retentionDays"));
        if (
          !Number.isSafeInteger(retentionDays) ||
          retentionDays < 1 ||
          retentionDays > 3650
        )
          throw Error("Choose retention from 1 to 3650 days");
        const nativeSync = form.get("nativeSync") === "yes";
        if (
          nativeSync &&
          !session.scope?.split(",").includes("write_customers")
        )
          throw Error(
            "Reauthorize this app with write_customers before enabling Shopify customer summaries",
          );
        await store.put("settings", "settings", "", {
          retentionDays,
          nativeSync,
        });
      } else {
        const userId = String(form.get("userId") || "");
        if (!/^\d{1,20}$/.test(userId))
          throw Error("Enter the staff Shopify user ID");
        if (intent === "grant")
          await store.put(`grant:${userId}`, "grant", userId, { userId });
        else await store.remove(`grant:${userId}`);
      }
    } else if (intent === "erase-incoming") {
      const id = String(form.get("incomingId") || ""),
        m = await store.get<any>(id);
      if (!id.startsWith("incoming:") || !m || form.get("confirmed") !== "yes")
        throw Error("Confirm incoming query erasure");
      const { digest } = await import("../lib/marketing.server");
      await store.put(`erased-incoming:${digest(m.id)}`, "tombstone", "", {
        at: Date.now(),
      });
      await store.remove(id);
    } else if (intent === "link-incoming") {
      const id = String(form.get("incomingId") || ""),
        m = await store.get<any>(id),
        customerId = String(form.get("customerId") || "");
      if (
        !id.startsWith("incoming:") ||
        !m ||
        !/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId) ||
        form.get("verified") !== "yes"
      )
        throw Error("Verify the incoming sender and customer account first");
      const response = await admin.graphql(
        `#graphql\nquery MarketingCustomer($id:ID!){customer(id:$id){id}}`,
        { variables: { id: customerId } },
      );
      const body = (await response.json()) as {
        errors?: unknown[];
        data?: { customer?: { id: string } };
      };
      if (
        !response.ok ||
        body.errors?.length ||
        body.data?.customer?.id !== customerId
      )
        throw Error("Customer not found in this store");
      await store.put(id, "incoming", customerId, {
        ...m,
        customerId,
        linkedBy: String(
          session.onlineAccessInfo?.associated_user.id || "owner",
        ),
        linkMethod: "staff_verified",
      });
    } else if (intent === "retry-incoming") {
      const id = String(form.get("incomingId") || ""),
        row = await store.get<any>(id);
      if (!id.startsWith("incoming:") || !row)
        throw Error("Incoming message not found");
      await store.put(id, "incoming", row.customerId || "", {
        ...row,
        status: "pending",
        attempts: 0,
      });
    } else if (intent === "sync-native") {
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
        throw Error("Enter a customer GID");
      await syncNative(session.shop, customerId, admin);
    } else if (intent === "link" || intent === "unlink") {
      const conversationId = String(form.get("conversationId") || ""),
        customerId = String(form.get("customerId") || "");
      if (
        !/^conversation:[a-f0-9]{64}$/.test(conversationId) ||
        !(await new WhatsAppStore(session.shop).get(conversationId))
      )
        throw Error("Conversation not found");
      const previous = await store.get<{customerId: string}>(conversationId);
      if (intent === "unlink") await store.remove(conversationId);
      else {
        if (
          !/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId) ||
          form.get("verified") !== "yes"
        )
          throw Error("Verify customer identity before linking");
        const response = await admin.graphql(
          `#graphql\nquery MarketingCustomer($id:ID!){ customer(id:$id){id} }`,
          { variables: { id: customerId } },
        );
        const body = (await response.json()) as {
          errors?: unknown[];
          data?: { customer?: { id: string } };
        };
        if (
          !response.ok ||
          body.errors?.length ||
          body.data?.customer?.id !== customerId
        )
          throw Error("Customer could not be verified in this store");
        await store.put(conversationId, "link", customerId, {
          conversationId,
          customerId,
          method: "staff_verified",
          at: Date.now(),
          actor: String(
            session.onlineAccessInfo?.associated_user.id || "owner",
          ),
        });
        await store.put(`native:${customerId}`, "native-sync", customerId, {
          status: "pending",
          nonce: crypto.randomUUID(),
        });
      }
      if (previous && (intent === "unlink" || previous.customerId !== customerId))
        await store.put(`native:${previous.customerId}`, "native-sync", previous.customerId, {
          status: "pending", nonce: crypto.randomUUID(),
        });
    } else if (intent === "erase") {
      if (form.get("confirmed") !== "yes")
        throw Error("Confirm customer history erasure");
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
        throw Error("Enter a customer GID");
      await new EmailLedger(session.shop).eraseCustomer(customerId);
    } else throw Error("Unknown action");
    return data({ message: "Saved." });
  } catch (error) {
    return data({ message: (error as Error).message }, { status: 400 });
  }
}
const stamp = (v: number | null) => (v ? new Date(v).toISOString() : "—");
const duration = (v: number | null) =>
  v === null
    ? "Unknown"
    : `${Math.floor(v / 3600)}h ${Math.floor((v % 3600) / 60)}m`;
export default function Marketing() {
  const state = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>();
  const query = (updates: Record<string, string>) => {
    const p = new URLSearchParams({
      from: new Date(state.filters.from).toISOString().slice(0, 10),
      to: new Date(state.filters.to).toISOString().slice(0, 10),
      customer: state.filters.customer,
      workflow: state.filters.workflow,
      page: String(state.filters.page),
      ...updates,
    });
    return `?${p}`;
  };
  return (
    <s-page heading="Customer marketing history">
      <s-section>
        <p>
          Review email engagement and WhatsApp selections by customer and
          campaign. Dates use UTC. Opens and clicks are observed events and can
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
              defaultValue={new Date(state.filters.from)
                .toISOString()
                .slice(0, 10)}
            />
          </label>{" "}
          <label>
            To{" "}
            <input
              type="date"
              name="to"
              defaultValue={new Date(state.filters.to)
                .toISOString()
                .slice(0, 10)}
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
      </s-section>
      <s-section heading="Email customer history">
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
                  <td>{stamp(m.sentAt)}</td>
                  <td>
                    {stamp(m.firstOpenedAt)}
                    <br />
                    {m.firstObservedOpenSeconds === null
                      ? ""
                      : duration(m.firstObservedOpenSeconds)}
                  </td>
                  <td>
                    {m.noObservedOpenSeconds === null
                      ? "—"
                      : `No observed open after ${duration(m.noObservedOpenSeconds)}`}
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
                  {stamp(e.at)} · {e.type}
                  {e.link ? ` · ${e.link}` : ""}
                </li>
              ))}
            </ol>
            <p>
              Latest 50 events shown; the export includes all retained events.
            </p>
          </details>
        ) : null}
      </s-section>
      <s-section heading="Incoming email queries">
        <p>
          Requires a Resend receiving domain. Sender addresses are unverified
          identities; incoming mail does not authenticate a customer.
        </p>
        {state.incoming.map((m: any) => (
          <details key={m.key}>
            <summary>
              {m.from} · {m.subject} · {m.status}
            </summary>
            <p>{stamp(m.at)}</p>
            <pre style={{ whiteSpace: "pre-wrap" }}>{m.text || String(m.html || "").replace(/<[^>]*>/g, " ")}</pre>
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
      </s-section>
      <s-section heading="Campaign performance">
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
      </s-section>
      <s-section heading="WhatsApp buttons and conversation paths">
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
              to={`/app/whatsapp?conversation=${encodeURIComponent(l.conversationId)}`}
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
      </s-section>
      {state.owner ? (
        <s-section heading="Access and retention">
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
        </s-section>
      ) : null}
      <s-section heading="Shopify customer summaries">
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
      </s-section>
      <s-section heading="Customer email history erasure">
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
      </s-section>
    </s-page>
  );
}
