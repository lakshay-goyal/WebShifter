import { requireDelivery } from "../lib/email-delivery-settings";
import { EmailEditorStore } from "../lib/email-editor-store.server";
import { Form, data, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { inactivityDelayMs, parseBundle } from "../lib/email-automation-package";
import { authenticate } from "../shopify.server";
import { requireMarketingAccess, sameOrigin } from "../lib/marketing.server";
import { requireSettingsOwner } from "../lib/settings.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  const installed = await db.emailAutomationPackage.findUnique({ where: { shop: session.shop } });
  const jobs = await db.emailAutomationJob.findMany({ where: { shop: session.shop }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, workflowId: true, stepId: true, status: true, dueAt: true } });
  const editor = await new EmailEditorStore(session.shop).state();
  return data({ editorVersion: editor.version, publishedRevision: installed?.revision || "", jobs, active: installed?.active ?? false, installed: Boolean(installed), updatedAt: installed?.updatedAt.toISOString() ?? null }, { headers: { "Cache-Control": "no-store" } });
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  sameOrigin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    if (intent === "import") {
      const file = form.get("bundle");
      if (!(file instanceof File) || file.size > 5_000_000) throw new Error("Choose a bundle JSON file under 5 MB");
      const bundle = parseBundle(JSON.parse(await file.text()));
      const store = new EmailEditorStore(session.shop);
      await store.state();
      await store.import(Number(form.get("version")), bundle, form.get("replace") === "yes");
      return data({ message: "Imported into draft. Open the editor to preview and publish; the existing live package is unchanged." });
    }
    if (intent === "activate") {
      const installed = await db.emailAutomationPackage.findUnique({ where: { shop: session.shop } });
      if (!installed) throw new Error("Import a package first");
      if (form.get("revision") !== installed.revision) throw new Error("The published package changed. Reload and review it before activation.");
      const bundle = parseBundle(JSON.parse(installed.payload));
      inactivityDelayMs(bundle.delivery ? String(bundle.delivery.inactivitySeconds) : process.env.EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS);
      if (bundle.delivery) requireDelivery(bundle.delivery);
      const scopes = session.scope?.split(",") || [];
      if (!scopes.includes("read_customers")) throw new Error("read_customers permission is required before activation");
      if (bundle.workflows.some((w) => ["cart.abandoned", "checkout.abandoned"].includes(w.trigger.event)) && !scopes.includes("read_orders")) throw new Error("read_orders permission is required for recovery purchase checks");
      if (!["EMAIL_AUTOMATION_SHOP", "EMAIL_AUTOMATION_BRIDGE_SECRET", "EMAIL_AUTOMATION_WORKER_SECRET", "RESEND_API_KEY", ...(bundle.delivery ? [] : ["EMAIL_AUTOMATION_FROM", "EMAIL_AUTOMATION_STORE_NAME", "EMAIL_AUTOMATION_STORE_URL"])].every((key) => process.env[key])) throw new Error("Configure sender, bridge, worker and store environment first");
      if (process.env.EMAIL_AUTOMATION_SHOP !== session.shop) throw new Error("Deployment shop does not match this installation");
      if (!bundle.delivery && bundle.workflows.some((w) => w.legal_class === "commercial") && (!process.env.EMAIL_AUTOMATION_POSTAL_ADDRESS || !/^https:\/\//.test(process.env.EMAIL_AUTOMATION_PREFERENCES_URL || ""))) throw new Error("Commercial workflows require a postal address and HTTPS preferences URL");
      const activated = await db.emailAutomationPackage.updateMany({ where: { shop: session.shop, revision: installed.revision }, data: { active: true } });
      if (activated.count !== 1) throw new Error("The published package changed. Reload and review it before activation.");
      return data({ message: "Email automation activated." });
    }
    if (intent === "deactivate") {
      await db.emailAutomationPackage.update({ where: { shop: session.shop }, data: { active: false } });
      return data({ message: "Email automation deactivated." });
    }
    if (intent === "suppress" || intent === "unsuppress") {
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId)) throw new Error("Enter a Shopify Customer GID");
      if (intent === "suppress") {
        await db.emailAutomationSuppression.upsert({ where: { shop_customerId: { shop: session.shop, customerId } }, create: { shop: session.shop, customerId, reason: "owner" }, update: { reason: "owner" } });
        await db.emailAutomationJob.updateMany({ where: { shop: session.shop, customerId, status: "pending" }, data: { status: "cancelled" } });
      } else await db.emailAutomationSuppression.deleteMany({ where: { shop: session.shop, customerId } });
      return data({ message: intent === "suppress" ? "Customer suppressed; pending jobs cancelled." : "Local suppression removed; marketing opt-in is still required." });
    }
    throw new Error("Unknown action");
  } catch (error) { return data({ message: (error as Error).message }, { status: 400 }); }
}
export default function EmailAutomation() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return <s-page heading="Email automation">
    <s-section><a href="/app/email-editor">Edit email content, template design and sequences</a></s-section>
    <s-section heading="Published email package">
      <p>Import a reviewed email_agent bundle into a draft. Merchant edits are preserved unless replacement is explicitly confirmed. Publish in the editor before activation.</p>
      <p>Installed: {state.installed ? "yes" : "no"}. Active: {state.active ? "yes" : "no"}. Published package updated: {state.updatedAt ?? "never"}.</p>
      {result?.message ? <p role="status">{result.message}</p> : null}
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="import" />
        <input type="hidden" name="version" value={state.editorVersion} />
        <label><input type="checkbox" name="replace" value="yes" /> Replace the current draft with this import</label>
        <label htmlFor="bundle">Bundle JSON</label> <input id="bundle" name="bundle" type="file" accept="application/json,.json" required />
        <button type="submit">Import package</button>
      </Form>
      <Form method="post"><input type="hidden" name="revision" value={state.publishedRevision} /><button type="submit" name="intent" value={state.active ? "deactivate" : "activate"}>{state.active ? "Deactivate" : "Activate"}</button></Form>
      <Form method="post">
        <label htmlFor="customerId">Customer GID</label> <input id="customerId" name="customerId" required />
        <button type="submit" name="intent" value="suppress">Suppress customer</button>
        <button type="submit" name="intent" value="unsuppress">Remove local suppression</button>
      </Form>
      <h2>Recent jobs</h2>
      <table><caption>Latest 30 email automation steps</caption><thead><tr><th scope="col">Workflow</th><th scope="col">Step</th><th scope="col">Status</th><th scope="col">Due</th></tr></thead>
        <tbody>{state.jobs.map((job) => <tr key={job.id}><td>{job.workflowId}</td><td>{job.stepId}</td><td>{job.status}</td><td>{new Date(job.dueAt).toISOString()}</td></tr>)}</tbody>
      </table>
    </s-section>
  </s-page>;
}
