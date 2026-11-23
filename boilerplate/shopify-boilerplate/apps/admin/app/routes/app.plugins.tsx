import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { authenticate } from "../shopify.server";
import { requireSettingsOwner } from "../lib/settings.server";
import { requireSameOriginMarketingFormPost } from "../features/marketing-history/marketing-dashboard-permissions.server";
import {
  addPluginWorkspace,
  readPluginWorkspaceSummaries,
} from "../features/plugin-dashboard/plugin-workspaces.server";
import { pluginCatalog } from "../features/plugin-dashboard/plugin-catalog";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  return data(
    {
      plugins: await readPluginWorkspaceSummaries(session.shop),
      owner: !!session.onlineAccessInfo?.associated_user.account_owner,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  requireSettingsOwner(session);
  requireSameOriginMarketingFormPost(request);
  const form = await request.formData();
  const id = String(form.get("pluginId") || "");
  await addPluginWorkspace(session.shop, id);
  return {
    message: `${pluginCatalog.find((p) => p.id === id)!.name} added to your workspace. Open it to complete setup.`,
  };
}
export { default } from "../features/plugin-dashboard/PluginLibraryPage";
