import { randomUUID } from "node:crypto";
import { Form, data, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { inactivityDelayMs, parseBundle } from "../lib/email-automation-package";
import { authenticate } from "../shopify.server";
import { requireSettingsOwner } from "../lib/settings.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  requireSettingsOwner(session);
  const installed = await db.emailAutomationPackage.findUnique({ where: { shop: session.shop } });
  const jobs = await db.emailAutomationJob.findMany({ where: { shop: session.shop }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, workflowId: true, stepId: true, status: true, dueAt: true } });
  return data({ jobs, active: installed?.active ?? false, installed: Boolean(installed), updatedAt: installed?.updatedAt.toISOString() ?? null }, { headers: { "Cache-Control": "no-store" } });
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  requireSettingsOwner(session);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    if (intent === "import") {
      const file = form.get("bundle");
      if (!(file instanceof File) || file.size > 5_000_000) throw new Error("Choose a bundle JSON file under 5 MB");
      const bundle = parseBundle(JSON.parse(await file.text()));
      await db.$transaction(async (tx) => {
        await tx.emailAutomationPackage.upsert({ where: { shop: session.shop }, create: { shop: session.shop, payload: JSON.stringify(bundle), active: false }, update: { payload: JSON.stringify(bundle), active: false, revision: randomUUID() } });
        await tx.emailAutomationJob.updateMany({ where: { shop: session.shop, status: { in: ["pending", "processing"] } }, data: { status: "cancelled" } });
      });
      return data({ message: `Imported ${bundle.workflows.length} validated workflows. Sending is off until activated.` });
    }
    if (intent === "activate") {
      const installed = await db.emailAutomationPackage.findUnique({ where: { shop: session.shop } });
      if (!installed) throw new Error("Import a package first");
      const bundle = parseBundle(JSON.parse(installed.payload));
      inactivityDelayMs(process.env.EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS);
      const scopes = session.scope?.split(",") || [];
      if (!scopes.includes("read_customers")) throw new Error("read_customers permission is required before activation");
      if (bundle.workflows.some((w) => ["cart.abandoned", "checkout.abandoned"].includes(w.trigger.event)) && !scopes.includes("read_orders")) throw new Error("read_orders permission is required for recovery purchase checks");
      if (!["EMAIL_AUTOMATION_SHOP", "EMAIL_AUTOMATION_FROM", "EMAIL_AUTOMATION_BRIDGE_SECRET", "EMAIL_AUTOMATION_WORKER_SECRET", "RESEND_API_KEY", "EMAIL_AUTOMATION_STORE_NAME", "EMAIL_AUTOMATION_STORE_URL"].every((key) => process.env[key])) throw new Error("Configure sender, bridge, worker and store environment first");
      if (process.env.EMAIL_AUTOMATION_SHOP !== session.shop) throw new Error("Deployment shop does not match this installation");
      if (bundle.workflows.some((w) => w.legal_class === "commercial") && (!process.env.EMAIL_AUTOMATION_POSTAL_ADDRESS || !/^https:\/\//.test(process.env.EMAIL_AUTOMATION_PREFERENCES_URL || ""))) throw new Error("Commercial workflows require a postal address and HTTPS preferences URL");
      await db.emailAutomationPackage.update({ where: { shop: session.shop }, data: { active: true } });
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
    <s-section heading="Static email package">
      <p>Import a reviewed email_agent bundle. Sending is off after every import. Only supported workflows are accepted.</p>
      <p>Installed: {state.installed ? "yes" : "no"}. Active: {state.active ? "yes" : "no"}. Last import: {state.updatedAt ?? "never"}.</p>
      {result?.message ? <p role="status">{result.message}</p> : null}
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="import" />
        <label htmlFor="bundle">Bundle JSON</label> <input id="bundle" name="bundle" type="file" accept="application/json,.json" required />
        <button type="submit">Import package</button>
      </Form>
      <Form method="post"><button type="submit" name="intent" value={state.active ? "deactivate" : "activate"}>{state.active ? "Deactivate" : "Activate"}</button></Form>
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
