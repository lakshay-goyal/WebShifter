import {
  DashboardPage,
  DashboardSection,
} from "../plugin-dashboard/DashboardLayout";
import type {
  action,
  loader,
} from "./email-automation-settings-request-handlers.server";
/** Load and submit the admin settings screen for installed email workflows and sending activation. */
import { Form, useActionData, useLoaderData } from "react-router";
export default function EmailAutomationSettingsPage() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <DashboardPage heading="Email automation">
      <DashboardSection>
        <a href="/app/email-editor">
          Edit email content, template design and sequences
        </a>
      </DashboardSection>
      <DashboardSection heading="Published email package">
        <p>
          Import a reviewed email_agent bundle into a draft. Merchant edits are
          preserved unless replacement is explicitly confirmed. Publish in the
          editor before activation.
        </p>
        <p>
          Installed: {state.installed ? "yes" : "no"}. Active:{" "}
          {state.active ? "yes" : "no"}. Published package updated:{" "}
          {state.updatedAt ?? "never"}.
        </p>
        {result?.message ? <p role="status">{result.message}</p> : null}
        <details>
          <summary>Import an agent package</summary>
          <Form method="post" encType="multipart/form-data">
            <input type="hidden" name="intent" value="import" />
            <input type="hidden" name="version" value={state.editorVersion} />
            <label>
              <input type="checkbox" name="replace" value="yes" /> Replace the
              current draft with this import
            </label>
            <label htmlFor="bundle">Bundle JSON</label>{" "}
            <input
              id="bundle"
              name="bundle"
              type="file"
              accept="application/json,.json"
              required
            />
            <button type="submit">Import package</button>
          </Form>
        </details>
        <Form method="post">
          <input
            type="hidden"
            name="revision"
            value={state.publishedRevision}
          />
          <button
            type="submit"
            name="intent"
            value={state.active ? "deactivate" : "activate"}
          >
            {state.active ? "Deactivate" : "Activate"}
          </button>
        </Form>
        <details>
          <summary>Customer sending exclusions</summary>
          <Form method="post">
            <label htmlFor="customerId">Customer GID</label>{" "}
            <input id="customerId" name="customerId" required />
            <button type="submit" name="intent" value="suppress">
              Suppress customer
            </button>
            <button type="submit" name="intent" value="unsuppress">
              Remove local suppression
            </button>
          </Form>
        </details>
        <h2>Expired steps</h2>
        <p>
          Steps more than six hours late (for example after a worker outage)
          are kept here instead of being dropped. Re-queue the ones that are
          still relevant.
        </p>
        {state.expiredJobs.length ? (
          <Form method="post">
            <table>
              <caption>Expired email automation steps</caption>
              <thead>
                <tr>
                  <th scope="col">Re-queue</th>
                  <th scope="col">Workflow</th>
                  <th scope="col">Step</th>
                  <th scope="col">Was due</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {state.expiredJobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <input
                        type="checkbox"
                        name="jobId"
                        value={job.id}
                        aria-label={`Re-queue ${job.workflowId} ${job.stepId}`}
                      />
                    </td>
                    <td>{job.workflowId}</td>
                    <td>{job.stepId}</td>
                    <td>{new Date(job.dueAt).toISOString()}</td>
                    <td>{job.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="submit" name="intent" value="requeue">
              Re-queue selected
            </button>
          </Form>
        ) : (
          <p>No expired steps.</p>
        )}
        <h2>Recent jobs</h2>
        <table>
          <caption>Latest 30 email automation steps</caption>
          <thead>
            <tr>
              <th scope="col">Workflow</th>
              <th scope="col">Step</th>
              <th scope="col">Status</th>
              <th scope="col">Due</th>
            </tr>
          </thead>
          <tbody>
            {state.jobs.map((job) => (
              <tr key={job.id}>
                <td>{job.workflowId}</td>
                <td>{job.stepId}</td>
                <td>{job.status}</td>
                <td>{new Date(job.dueAt).toISOString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DashboardSection>
    </DashboardPage>
  );
}
