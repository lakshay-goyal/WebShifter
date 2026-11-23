/** Authorize and process email-marketing dashboard reads and writes. */
import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { authenticate } from "../../shopify.server";
import { requireAuthorizedMarketingDashboardAccess } from "../marketing-history/marketing-dashboard-permissions.server";
import { EmailMarketingWorkspaceRepository } from "./email-editor-workspace-repository.server";
import { renderEmailTemplateDraftPreview } from "./email-template-and-sequence-draft-model";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  return data(
    await new EmailMarketingWorkspaceRepository(
      session.shop,
    ).loadEmailEditorWorkspace(),
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return Response.json(
      { error: "Use a same-origin JSON request" },
      { status: 403 },
    );
  try {
    const raw = await request.text();
    if (raw.length > 10000000) throw Error("Draft is too large");
    const input = JSON.parse(raw);
    const version = Number(input.version);
    if (!Number.isSafeInteger(version) || version < 0)
      throw Error("Invalid draft version");
    const store = new EmailMarketingWorkspaceRepository(session.shop);
    if (input.intent === "preview")
      return Response.json(
        {
          preview: renderEmailTemplateDraftPreview(
            input.document,
            String(input.emailId),
          ),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    let result;
    if (input.intent === "reload")
      result = await store.loadEmailEditorWorkspace();
    else if (input.intent === "save-draft")
      result = await store.saveEmailEditorDraft(version, input.document);
    else if (input.intent === "publish")
      result = await store.publishSavedEmailWorkflowDraft(version);
    else if (input.intent === "restore")
      result = await store.restorePublishedEmailRevisionIntoDraft(
        version,
        String(input.id),
      );
    else if (input.intent === "import")
      result = await store.importAgentPackageIntoEmailDraft(
        version,
        input.bundle,
        input.replace === true,
      );
    else throw Error("Unknown editor action");
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
