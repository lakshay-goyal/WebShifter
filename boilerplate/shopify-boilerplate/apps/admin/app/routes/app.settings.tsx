import db from "../db.server";
import { withSettingsWriteLock } from "../lib/settings-lock.server";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import {
  SETTINGS_FIELDS,
  SETTINGS_CHOICES,
  LAYOUT_FIELDS,
  parseStoreSettings,
} from "@agency/commerce-core";
import { authenticate } from "../shopify.server";
import {
  ensureDefinition,
  readSettings,
  requireSettingsOwner,
  saveSettings,
  publishSettings,
} from "../lib/settings.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  requireSettingsOwner(session);
  const current = await readSettings(admin);
  const draft = await readSettings(admin, "draft");
  return data(
    { ...current, settings: draft.exists ? draft.settings : current.settings },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  requireSettingsOwner(session);
  if (request.method !== "POST")
    throw new Response("Method not allowed", { status: 405 });
  const form = await request.formData();
  return withSettingsWriteLock(db, session.shop, async () => {
    try {
      const settings = parseStoreSettings(
        Object.fromEntries(
          SETTINGS_FIELDS.map((key) => [key, form.get(key) ?? ""]),
        ),
      );
      const intent = form.get("intent");
      if (!["draft", "publish", "revert"].includes(String(intent)))
        throw new Error("Unknown action");
      const current = await readSettings(admin);
      if (form.get("revision") !== current.revision)
        return data(
          {
            error: "Published settings changed. Reload before saving.",
            message: "",
          },
          { status: 409 },
        );
      await ensureDefinition(admin);
      if (intent === "revert") {
        const previous = await readSettings(admin, "previous");
        if (!previous.exists) throw new Error("No previous version to restore");
        await publishSettings(admin, current, previous.settings);
      } else if (intent === "publish") {
        await publishSettings(admin, current, settings);
      } else await saveSettings(admin, settings, "draft");
      return data(
        {
          error: "",
          message:
            intent === "draft"
              ? "Draft saved. Published storefront unchanged."
              : "Published. Refresh the storefront or native catalog to see changes.",
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      return data(
        {
          error:
            error instanceof Error
              ? error.message
              : "Settings could not be saved",
          message: "",
        },
        { status: 422 },
      );
    }
  });
}

export default function Settings() {
  const { settings, revision } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <s-page heading="Storefront settings">
      <s-section heading="Content, design and business settings">
        <p>
          Changes apply to your web storefront and native app after publishing
          and refresh. Only the store owner can use this editor. Product data
          and store branding remain in Shopify Products and Brand settings.
        </p>
        {result?.error ? <p role="alert">{result.error}</p> : null}
        {result?.message ? <p role="status">{result.message}</p> : null}
        <Form method="post" key={`${revision}:${result?.message ?? ""}`}>
          <input type="hidden" name="revision" value={revision} />
          {SETTINGS_FIELDS.map((key) => (
            <p key={key}>
              <label>
                {key.replaceAll("_", " ")}
                <br />
                {SETTINGS_CHOICES[key] ? (
                  <select name={key} defaultValue={settings[key]}>
                    {SETTINGS_CHOICES[key]?.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                ) : key === "hero_description" || LAYOUT_FIELDS.has(key) ? (
                  <textarea
                    name={key}
                    defaultValue={settings[key]}
                    maxLength={LAYOUT_FIELDS.has(key) ? 50000 : 4000}
                    rows={LAYOUT_FIELDS.has(key) ? 12 : 5}
                  />
                ) : (
                  <input
                    name={key}
                    defaultValue={settings[key]}
                    maxLength={500}
                  />
                )}
              </label>
            </p>
          ))}
          <p>
            Hero image: HTTPS URL copied from Shopify Files. Sections accepts
            the legacy comma-separated hero, products, collections list or the
            validated version-1 JSON layout documented in the storefront section
            README. Structured layouts support repeated families, stable unique
            IDs, variants, content, visibility, backgrounds, shaped dividers
            and decorations. Product layout and collection layout accept blank
            (the default page) or a version-1 JSON module list. Font display
            and font body choose self-hosted faces. Free shipping threshold:
            decimal amount in the selected market currency, or blank to hide.
          </p>
          <button
            name="intent"
            value="draft"
            disabled={navigation.state !== "idle"}
          >
            Save draft
          </button>{" "}
          <button
            name="intent"
            value="publish"
            disabled={navigation.state !== "idle"}
          >
            Publish
          </button>{" "}
          <button
            name="intent"
            value="revert"
            disabled={navigation.state !== "idle"}
          >
            Restore previous published version
          </button>
        </Form>
      </s-section>
    </s-page>
  );
}
