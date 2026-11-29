import {
  DashboardPage,
  DashboardSection,
} from "../plugin-dashboard/DashboardLayout";
import type {
  action,
  loader,
} from "./whatsapp-support-dashboard-request-handlers.server";
/** One-time WhatsApp chatbot: visual flow builder, chatbot settings and activate/pause (/app/whatsapp). */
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
  const connection = state.connection;
  return (
    <DashboardPage
      heading="WhatsApp chatbot"
      description="Shape the customer journey with a published chatbot workflow. Your team helps customers from the WhatsApp inbox."
    >
      {result ? (
        <p role={result.ok ? "status" : "alert"}>{result.message}</p>
      ) : null}
      <p>
        <Link to="/app/whatsapp-inbox">
          WhatsApp inbox, connection and campaigns
        </Link>
        {connection ? "" : " — connect your WhatsApp Business account there first."}
      </p>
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
      {state.owner ? (
        <WhatsAppRuntimeSettingsSection settings={state.runtimeSettings} />
      ) : null}
    </DashboardPage>
  );
}
