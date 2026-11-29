/**
 * /app/agent-packages: the client imports the starter package that shipped with their app (or uploads a new one),
 * edits the draft as raw JSON, and downloads drafts. Every import and save lands as a DRAFT; publishing stays in
 * the owning plugin's visual editor. Shared infrastructure: each package kind (email, WhatsApp) is contributed by
 * its one-time plugin through the `agentPackageKind` optional hook, so a client without that plugin (a premium
 * client) lists no packages of that kind. Starter packages are addressed by opaque id only.
 */
import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import { listOptionalPluginHooks } from "../../lib/optional-plugin-hooks.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import {
  AgentPackageInputError,
  agentPackageErrorMessage as errorMessage,
  type AgentPackageFieldError,
  type AgentPackageKindProvider,
  type EmailAgentPackageKindProvider,
  type WhatsAppAgentPackageKindProvider,
  parseJsonWithPosition,
} from "./agent-package-kinds.server";
import {
  AGENT_PACKAGE_SIZE_LIMITS,
  listStarterAgentPackages,
  readStarterAgentPackage,
  resolveStarterPackageDirectories,
  type AgentPackageKind,
} from "./agent-starter-packages.server";

export { lineAndColumnAt, parseJsonWithPosition, type AgentPackageFieldError } from "./agent-package-kinds.server";
export type AgentPackagesActionResult = {
  ok: boolean;
  message: string;
  editor?: AgentPackageKind;
  errors?: AgentPackageFieldError[];
  /** The user's submitted text, returned on failure so edits are never lost. */
  text?: string;
};

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/** The package kinds this client's plugins contribute (none in a client without one-time plugins). */
async function agentPackageKinds() {
  const providers = await listOptionalPluginHooks("agentPackageKind");
  const byKind = <K extends AgentPackageKind>(kind: K) =>
    providers.find((p): p is Extract<AgentPackageKindProvider, { kind: K }> => p.kind === kind) ?? null;
  return { providers, email: byKind("email"), whatsapp: byKind("whatsapp") };
}
function requireKind(provider: AgentPackageKindProvider | null, kind: AgentPackageKind): AgentPackageKindProvider {
  if (!provider) throw new Error(`This client has no ${kind === "email" ? "Email marketing" : "WhatsApp support"} plugin to import ${kind} packages into.`);
  return provider;
}

/* ---------------------------------------------------------------- loader */

const jsonDownload = (shop: string, name: string, body: unknown) =>
  new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${shop.replace(/[^a-z0-9.-]/gi, "")}-${name}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const shop = session.shop;
  const owner = !!session.onlineAccessInfo?.associated_user.account_owner;
  const kinds = await agentPackageKinds();
  const download = new URL(request.url).searchParams.get("download");
  if (download) {
    for (const provider of kinds.providers) {
      const result = await provider.download(shop, download);
      if (result instanceof Response) return result;
      if (result) return jsonDownload(shop, result.filename, result.body);
    }
    throw new Response("Unknown download", { status: 400 });
  }
  const [email, whatsapp] = await Promise.all([
    kinds.email ? (kinds.email as EmailAgentPackageKindProvider).loadState(shop) : null,
    kinds.whatsapp ? (kinds.whatsapp as WhatsAppAgentPackageKindProvider).loadState(shop) : null,
  ]);
  const available = new Set(kinds.providers.map((p) => p.kind));
  const directories = resolveStarterPackageDirectories();
  return data({
    owner,
    packages: listStarterAgentPackages().filter((entry) => available.has(entry.kind)),
    starterDirConfigured: !!directories.starterDir,
    email,
    whatsapp,
  });
}

/* ---------------------------------------------------------------- action */

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSettingsOwner(session);
  requireSameOriginMarketingFormPost(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = str(form, "intent");
  const editor = intent === "save-raw-email" ? "email" : intent === "save-raw-whatsapp" ? "whatsapp" : undefined;
  const submittedText = editor ? str(form, "json") : undefined;
  const ok = (message: string) => data<AgentPackagesActionResult>({ ok: true, message, editor });
  try {
    const kinds = await agentPackageKinds();
    if (intent === "import-starter") {
      const { entry, bundle } = readStarterAgentPackage(str(form, "id"));
      const provider = requireKind(kinds[entry.kind], entry.kind);
      const saved = await provider.importAsDraft(shop, bundle, {
        replace: str(form, "replace") === "yes",
        source: `starter:${entry.file}`,
      });
      return ok(`Imported ${entry.file} as ${saved.draft}. ${saved.review}`);
    }
    if (intent === "upload") {
      const file = form.get("package");
      if (!file || typeof file === "string" || !file.size) throw new Error("Choose a .json package file to upload.");
      if (file.size > AGENT_PACKAGE_SIZE_LIMITS.email) throw new Error("Packages must be under 5 MB.");
      const name = (file.name || "upload.json").replace(/[^\w.-]/g, "_").slice(0, 120);
      const bundle = parseJsonWithPosition(await file.text());
      const provider = kinds.providers.find((p) => p.detect(bundle));
      if (!provider)
        throw new AgentPackageInputError("This file is not an email or WhatsApp agent package.", [
          { path: "schema", message: `Expected an "agency-email-bundle/v1" email bundle or a WhatsApp package with a graph` },
        ]);
      if (file.size > AGENT_PACKAGE_SIZE_LIMITS[provider.kind]) throw new Error("WhatsApp packages must be under 2 MB.");
      const saved = await provider.importAsDraft(shop, bundle, {
        replace: str(form, "replace") === "yes",
        source: `upload:${name}`,
      });
      return ok(`Uploaded ${name} as ${saved.draft}.`);
    }
    if (editor) return ok(await requireKind(kinds[editor], editor).saveRawDraft(shop, submittedText ?? "", form));
    return data<AgentPackagesActionResult>({ ok: false, message: "Unknown action" }, { status: 400 });
  } catch (error) {
    if (error instanceof Response) throw error;
    return data<AgentPackagesActionResult>(
      {
        ok: false,
        message: errorMessage(error),
        editor,
        errors: error instanceof AgentPackageInputError ? error.errors : undefined,
        text: submittedText,
      },
      { status: 400 },
    );
  }
}
