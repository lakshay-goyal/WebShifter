import {
  DashboardPage,
  DashboardSection,
} from "../plugin-dashboard/DashboardLayout";
/** Client-facing Premium controls are generated from the shared operation catalog. */
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { useState } from "react";
import { PremiumServiceResult } from "./PremiumServiceResult";
import { premiumOperations } from "./premium-plugin-contracts";
import type {
  loader,
  action,
} from "./premium-dashboard-request-handlers.server";
export default function WhatsAppPremiumDashboardPage() {
  const connection = useLoaderData<typeof loader>(),
    result = useActionData<typeof action>(),
    navigation = useNavigation();
  const [operationId, setOperationId] = useState("reports");
  const selected = premiumOperations.find(
    (operation) => operation.id === operationId,
  )!;
  return (
    <DashboardPage heading="WhatsApp Premium">
      <DashboardSection heading="Your Premium connection">
        <p>
          Daily checks, weekly improvement reports and reviewed outreach use
          your connected Premium service.
        </p>
        <p>
          {connection.configured
            ? `Client: ${connection.tenantId} · ${connection.enabled ? "Enabled" : "Disabled"}`
            : "Setup pending: ask your agency to configure this store’s Premium service connection."}
        </p>
        {connection.owner && connection.configured && (
          <Form method="post">
            <input
              type="hidden"
              name="operation"
              value={connection.enabled ? "disable" : "enable"}
            />
            <button type="submit" disabled={navigation.state !== "idle"}>
              {connection.enabled
                ? "Disable Premium dashboard and data feed"
                : "Enable Premium dashboard and data feed"}
            </button>
          </Form>
        )}
        <p>
          Provider credentials and OpenAI settings stay on the Premium server.
          Daily and weekly jobs run on its configured scheduler. Turning off
          this connection blocks the feed; pause sending separately before
          retiring the service.
        </p>
      </DashboardSection>
      {connection.enabled && (
        <DashboardSection heading="Premium services">
          <Form method="post" key={operationId}>
            <label>
              Choose a service{" "}
              <select
                name="operation"
                value={operationId}
                onChange={(event) => setOperationId(event.target.value)}
              >
                {Array.from(
                  new Set(
                    premiumOperations.map((operation) => operation.group),
                  ),
                ).map((group) => (
                  <optgroup label={group} key={group}>
                    {premiumOperations
                      .filter((operation) => operation.group === group)
                      .map((operation) => (
                        <option key={operation.id} value={operation.id}>
                          {operation.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {selected.fields.map((field) => (
              <p key={field.name}>
                <label>
                  {field.label}
                  <br />
                  {["textarea", "list", "optional_list", "json"].includes(
                    field.type,
                  ) ? (
                    <textarea
                      name={field.name}
                      rows={field.type === "textarea" ? 4 : 3}
                      required={!field.type.startsWith("optional_")}
                      maxLength={64000}
                      style={{ width: "100%", maxWidth: 700 }}
                    />
                  ) : (
                    <input
                      name={field.name}
                      required={!field.type.startsWith("optional_")}
                      type={field.type.endsWith("number") ? "number" : "text"}
                      step="any"
                      min={field.type === "number" ? 0 : undefined}
                      style={{ width: "100%", maxWidth: 700 }}
                    />
                  )}
                </label>
              </p>
            ))}
            {selected.confirm && (
              <p>
                <label>
                  <input name="confirm" type="checkbox" value="yes" required />{" "}
                  I reviewed the audience, message or customer action and
                  approve proceeding.
                </label>
              </p>
            )}
            <button
              type="submit"
              disabled={!connection.owner || navigation.state !== "idle"}
            >
              {navigation.state === "submitting"
                ? "Processing…"
                : selected.label}
            </button>
          </Form>
          {!connection.owner && (
            <p>
              A store owner runs Premium operations. Your marketing access lets
              you view connection status.
            </p>
          )}
          <p>
            Campaign drafts require a separate approval using their review
            fingerprint. Actual sending also requires current Meta template
            approval, consent, budget and an enabled live-sending policy.
            Releasing a Premium handoff leaves the support bot paused until you
            resume it in the support inbox.
          </p>
        </DashboardSection>
      )}
      {result && (
        <DashboardSection
          heading={
            "error" in result ? "Action needs attention" : "Service result"
          }
        >
          <div role="status">
            {"error" in result ? (
              <p>{result.error}</p>
            ) : (
              <PremiumServiceResult value={result.result} />
            )}
          </div>
        </DashboardSection>
      )}
    </DashboardPage>
  );
}
