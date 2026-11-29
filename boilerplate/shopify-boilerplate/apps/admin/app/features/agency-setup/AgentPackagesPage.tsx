/** Agent packages: import a starter or uploaded package as a draft, edit drafts as raw JSON, download them. */
import { useState } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { DashboardPage, DashboardSection, DashboardTasks } from "../plugin-dashboard/DashboardLayout";
import type { action, loader } from "./agent-packages-request-handlers.server";
import "./agency-pages.css";

const TASKS = [
  { id: "starter", label: "Starter packages", description: "Import the package that shipped with your app. Imports always land as drafts." },
  { id: "upload", label: "Upload", description: "Upload a new email or WhatsApp package file from your agency. It lands as a draft." },
  { id: "email", label: "Email draft JSON", description: "Edit the email draft as JSON. Publish from the email editor." },
  { id: "whatsapp", label: "WhatsApp draft JSON", description: "Edit the WhatsApp draft as JSON. Publish from the WhatsApp page." },
] as const;

const shortRevision = (rev?: string | null) => (rev ? rev.replace(/^sha256:/, "").slice(0, 12) : "—");
const formatDate = (iso?: string | number | null) => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

function DownloadButton({ kind, label }: { kind: string; label: string }) {
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          setError("");
          // App Bridge authenticates same-origin fetches inside the embedded admin.
          const response = await fetch(`/app/agent-packages?download=${kind}`);
          if (!response.ok) return setError(await response.text());
          const name =
            /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") || "")?.[1] || `${kind}.json`;
          const url = URL.createObjectURL(await response.blob());
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = name;
          anchor.click();
          URL.revokeObjectURL(url);
        }}
      >
        {label}
      </button>
      {error ? (
        <span role="alert" className="ag-errors">
          {error}
        </span>
      ) : null}
    </>
  );
}

function Errors({ errors }: { errors?: { path: string; message: string }[] }) {
  if (!errors?.length) return null;
  return (
    <ul className="ag-errors" role="alert">
      {errors.map((e, i) => (
        <li key={`${e.path}-${i}`}>
          <span className="ag-code">{e.path}</span> {e.message}
        </li>
      ))}
    </ul>
  );
}

export default function AgentPackagesPage() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const disabled = busy || !state.owner;
  const failedEditor = result && !result.ok ? result.editor : undefined;
  const emailText = failedEditor === "email" && result?.text !== undefined ? result.text : (state.email?.text ?? "");
  const whatsappText = failedEditor === "whatsapp" && result?.text !== undefined ? result.text : (state.whatsapp?.text ?? "");
  return (
    <DashboardPage
      heading="Agent packages"
      description="Import your agency's email and WhatsApp packages, adjust them, and publish when ready. Nothing goes live until you publish."
    >
      {result?.message ? (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "" : "ag-errors"}>
          {result.message}
        </p>
      ) : null}
      {!result?.editor ? <Errors errors={result?.errors} /> : null}
      {!state.owner ? <p role="status">Only the store owner can import or save packages.</p> : null}
      <DashboardSection heading="Current state">
        <table className="ag-table">
          <tbody>
            {state.email ? (
            <tr>
              <th>Email</th>
              <td>
                Draft version <span className="ag-code">{state.email.version}</span> ({state.email.sequences} marketing
                sequences). Live: {state.email.publishedRevision ? <span className="ag-code">{shortRevision(state.email.publishedRevision)}</span> : "not published"}
                {state.email.publishedRevision ? (state.email.active ? " (sending on)" : " (sending off)") : ""}
              </td>
            </tr>
            ) : null}
            {state.whatsapp ? (
            <tr>
              <th>WhatsApp</th>
              <td>
                Draft {state.whatsapp.hasDraft ? <span className="ag-code">{state.whatsapp.etag.slice(0, 8)}</span> : "none"}. Live:{" "}
                {state.whatsapp.publishedRevision ? (
                  <>
                    <span className="ag-code">{shortRevision(state.whatsapp.publishedRevision.packageRevision || state.whatsapp.publishedRevision.id)}</span>{" "}
                    published {formatDate(state.whatsapp.publishedRevision.publishedAt)}
                  </>
                ) : (
                  "not published"
                )}
              </td>
            </tr>
            ) : null}
            {!state.email && !state.whatsapp ? (
              <tr>
                <td>This client has no plugin that uses agent packages.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </DashboardSection>
      <DashboardTasks
        tasks={TASKS.filter((task) =>
          task.id === "starter" ? true : task.id === "upload" ? !!(state.email || state.whatsapp) : !!state[task.id],
        )}
      >
        <DashboardSection heading="Starter packages">
          {state.packages.length ? (
            <div className="ag-scroll">
              <table className="ag-table">
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th>Source</th>
                    <th>File</th>
                    <th>Tenant</th>
                    <th>Revision</th>
                    <th>Generated</th>
                    <th>Import</th>
                  </tr>
                </thead>
                <tbody>
                  {state.packages.map((p) => (
                    <tr key={p.id}>
                      <td>{p.kind === "email" ? "Email" : "WhatsApp"}</td>
                      <td>{p.source === "starter" ? "Your starter" : "Sample"}</td>
                      <td>
                        <span className="ag-code">{p.file}</span>
                      </td>
                      <td>{p.meta.tenant || "—"}</td>
                      <td>
                        <span className="ag-code">{shortRevision(p.meta.package_revision)}</span>
                      </td>
                      <td>{formatDate(p.meta.generated_at)}</td>
                      <td>
                        <Form method="post" className="ag-actions">
                          <input type="hidden" name="intent" value="import-starter" />
                          <input type="hidden" name="id" value={p.id} />
                          {p.kind === "email" ? (
                            <label className="ag-hint">
                              <input type="checkbox" name="replace" value="yes" /> Replace current draft
                            </label>
                          ) : null}
                          <button disabled={disabled}>Import as draft</button>
                        </Form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ag-hint">
              No packages found.{" "}
              {state.starterDirConfigured
                ? "Your agent-packages folder has no email or whatsapp *.bundle.json files yet."
                : "Ask your agency to ship them in agent-packages/{email,whatsapp}/ or set AGENCY_AGENT_PACKAGES_DIR."}
            </p>
          )}
        </DashboardSection>
        {state.email || state.whatsapp ? (
        <DashboardSection heading="Upload a package">
          <Form method="post" encType="multipart/form-data" className="ag-form">
            <input type="hidden" name="intent" value="upload" />
            <label>
              Package file
              <input type="file" name="package" accept=".json,application/json" required />
              <small>Email bundles up to 5 MB, WhatsApp packages up to 2 MB. The type is detected from the file.</small>
            </label>
            <label>
              <span>
                <input type="checkbox" name="replace" value="yes" /> Replace current email draft
              </span>
              <small>Required when your email draft already has sequences.</small>
            </label>
            <div className="ag-actions ag-wide">
              <button disabled={disabled}>Upload as draft</button>
            </div>
          </Form>
        </DashboardSection>
        ) : null}
        {state.email ? (
        <DashboardSection heading="Email draft JSON">
          <Form method="post" className="ag-form">
            <input type="hidden" name="intent" value="save-raw-email" />
            <input type="hidden" name="version" value={state.email.version} />
            <label className="ag-wide">
              Draft document (agency-email-editor/v1), or paste an agency-email-bundle/v1 to import it
              <textarea
                key={`email-${state.email.version}-${failedEditor === "email" ? "failed" : "ok"}`}
                name="json"
                className="ag-json"
                spellCheck={false}
                defaultValue={emailText}
              />
            </label>
            {failedEditor === "email" ? <div className="ag-wide"><Errors errors={result?.errors} /></div> : null}
            <div className="ag-actions ag-wide">
              <button disabled={disabled}>Save as new draft revision</button>
              <DownloadButton kind="email-draft" label="Download draft" />
              <DownloadButton kind="email-bundle" label="Download compiled bundle" />
              <Link to="/app/email-editor">Edit visually and publish</Link>
            </div>
          </Form>
        </DashboardSection>
        ) : null}
        {state.whatsapp ? (
        <DashboardSection heading="WhatsApp draft JSON">
          <Form method="post" className="ag-form">
            <input type="hidden" name="intent" value="save-raw-whatsapp" />
            <input type="hidden" name="etag" value={state.whatsapp.etag} />
            <label className="ag-wide">
              WhatsApp package{state.whatsapp.hasDraft ? "" : state.whatsapp.text ? " (showing the live package; saving creates a draft)" : ""}
              <textarea
                key={`whatsapp-${state.whatsapp.etag}-${failedEditor === "whatsapp" ? "failed" : "ok"}`}
                name="json"
                className="ag-json"
                spellCheck={false}
                defaultValue={whatsappText}
              />
            </label>
            {failedEditor === "whatsapp" ? <div className="ag-wide"><Errors errors={result?.errors} /></div> : null}
            <div className="ag-actions ag-wide">
              <button disabled={disabled}>Save as draft</button>
              {state.whatsapp.hasDraft ? <DownloadButton kind="whatsapp-draft" label="Download draft" /> : null}
              <Link to="/app/whatsapp">Review and publish</Link>
            </div>
          </Form>
        </DashboardSection>
        ) : null}
      </DashboardTasks>
    </DashboardPage>
  );
}
