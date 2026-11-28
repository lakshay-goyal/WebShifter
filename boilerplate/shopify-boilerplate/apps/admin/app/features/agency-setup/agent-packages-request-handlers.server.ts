/**
 * /app/agent-packages: the client imports the starter package that shipped with their app (or uploads a new one),
 * edits the draft as raw JSON, and downloads drafts. Every import and save lands as a DRAFT; publishing stays in
 * the visual editors (/app/email-editor, /app/whatsapp). Starter packages are addressed by opaque id only.
 */
import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import { EmailMarketingWorkspaceRepository } from "../email-marketing/email-editor-workspace-repository.server";
import {
  validateEmailAutomationRuntimePackage,
  validateEmailBundleMeta,
} from "../email-marketing/email-workflow-package-validation";
import { compileEmailEditorDraftForDelivery } from "../email-marketing/email-template-and-sequence-draft-model";
import { parseEmailSenderAndDeliverySettings } from "../email-marketing/email-sender-and-delivery-settings";
import { WhatsAppConversationRecordRepository } from "../whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  saveWhatsAppWorkflowDraft,
  type PublishedWhatsAppWorkflowRevision,
  type WhatsAppWorkflowDraft,
} from "../whatsapp-support/whatsapp-workflow-and-message-orchestration.server";
import { validateWhatsAppChatbotWorkflowPackage } from "../whatsapp-support/whatsapp-chatbot-workflow-engine.mjs";
import {
  AGENT_PACKAGE_SIZE_LIMITS,
  listStarterAgentPackages,
  readStarterAgentPackage,
  resolveStarterPackageDirectories,
  type AgentPackageKind,
} from "./agent-starter-packages.server";

export type AgentPackageFieldError = { path: string; message: string };
export type AgentPackagesActionResult = {
  ok: boolean;
  message: string;
  editor?: "email" | "whatsapp";
  errors?: AgentPackageFieldError[];
  /** The user's submitted text, returned on failure so edits are never lost. */
  text?: string;
};

const EMAIL_BUNDLE_SCHEMA = "agency-email-bundle/v1";
const EMAIL_EDITOR_SCHEMA = "agency-email-editor/v1";
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

class AgentPackageInputError extends Error {
  constructor(
    message: string,
    readonly errors: AgentPackageFieldError[],
  ) {
    super(message);
  }
}

/* ---------------------------------------------------------------- JSON syntax errors with line:column */

/** Offset of the first JSON syntax error, or -1. Used when the engine's message carries no position. */
function scanJsonSyntaxErrorOffset(text: string): number {
  let i = 0;
  const fail = (): never => {
    throw i;
  };
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++;
  };
  const literal = (word: string) => {
    if (text.startsWith(word, i)) i += word.length;
    else fail();
  };
  const string = () => {
    i++;
    for (;;) {
      if (i >= text.length) fail();
      const c = text[i];
      if (c === '"') return void i++;
      if (c === "\\") {
        const e = text[i + 1];
        if (e === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) (i += 1), fail();
          i += 6;
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) i += 2;
        else (i += 1), fail();
      } else if (c < " ") fail();
      else i++;
    }
  };
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      ws();
      if (text[i] === "}") return void i++;
      for (;;) {
        ws();
        if (text[i] !== '"') fail();
        string();
        ws();
        if (text[i] !== ":") fail();
        i++;
        value();
        ws();
        if (text[i] === ",") i++;
        else if (text[i] === "}") return void i++;
        else fail();
      }
    }
    if (c === "[") {
      i++;
      ws();
      if (text[i] === "]") return void i++;
      for (;;) {
        value();
        ws();
        if (text[i] === ",") i++;
        else if (text[i] === "]") return void i++;
        else fail();
      }
    }
    if (c === '"') return string();
    if (c === "t") return literal("true");
    if (c === "f") return literal("false");
    if (c === "n") return literal("null");
    number.lastIndex = i;
    if (number.test(text)) return void (i = number.lastIndex);
    fail();
  };
  try {
    value();
    ws();
    return i < text.length ? i : -1;
  } catch (offset) {
    return typeof offset === "number" ? offset : 0;
  }
}

export function lineAndColumnAt(text: string, offset: number) {
  const before = text.slice(0, Math.max(0, Math.min(offset, text.length)));
  const lines = before.split("\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

/** Parse JSON or throw an AgentPackageInputError whose path is `line L:column C`. */
export function parseJsonWithPosition(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const message = errorMessage(error);
    const reported = /position (\d+)/i.exec(message);
    const offset = reported ? Number(reported[1]) : scanJsonSyntaxErrorOffset(text);
    const { line, column } = lineAndColumnAt(text, offset < 0 ? text.length : offset);
    const detail = message.replace(/\s*(?:in JSON )?at position \d+.*$/i, "").replace(/^JSON Parse error:\s*/i, "");
    throw new AgentPackageInputError(`The JSON is not valid (line ${line}, column ${column}).`, [
      { path: `line ${line}:column ${column}`, message: detail || "Invalid JSON" },
    ]);
  }
}

/* ---------------------------------------------------------------- localize validator messages */

const tryRun = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return errorMessage(error);
  }
};

/** The first failing workflow in an email bundle, validated one workflow at a time. */
export function localizeEmailBundleErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isObject(input)) return [{ path: "$", message: "An email bundle must be a JSON object" }];
  if (input.schema !== EMAIL_BUNDLE_SCHEMA) return [{ path: "schema", message: `Expected "${EMAIL_BUNDLE_SCHEMA}"` }];
  if (!Array.isArray(input.workflows)) return [{ path: "workflows", message: "Expected an array of workflows" }];
  if (!isObject(input.emails)) return [{ path: "emails", message: "Expected an object of emails by id" }];
  const metaError = tryRun(() => validateEmailBundleMeta(input.meta));
  if (metaError) return [{ path: "meta", message: metaError }];
  const errors: AgentPackageFieldError[] = [];
  input.workflows.forEach((workflow, index) => {
    const failure = tryRun(() => validateEmailAutomationRuntimePackage({ ...input, workflows: [workflow] }));
    if (failure) {
      const id = isObject(workflow) && typeof workflow.workflow_id === "string" ? ` (${workflow.workflow_id})` : "";
      errors.push({ path: `workflows[${index}]`, message: `${failure}${id}` });
    }
  });
  return errors.length ? errors.slice(0, 20) : [{ path: "$", message }];
}

const SENTINEL_FLOW = { id: "", name: "", enabled: true, trigger: "", steps: [] };

/** Re-run the draft compiler on reduced copies so a single validator message gets a document path. */
export function localizeEmailDraftErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isObject(input)) return [{ path: "$", message: "The draft must be a JSON object" }];
  if (input.schema !== EMAIL_EDITOR_SCHEMA) return [{ path: "schema", message: `Expected "${EMAIL_EDITOR_SCHEMA}"` }];
  if (!Array.isArray(input.flows) || input.flows.length < 1 || input.flows.length > 30)
    return [{ path: "flows", message: "Expected 1 to 30 sequences" }];
  if (!isObject(input.templates)) return [{ path: "templates", message: "Expected an object of templates by id" }];
  if (!isObject(input.base) || !Array.isArray(input.base.workflows))
    return [{ path: "base.workflows", message: "Expected the agent package's workflows" }];
  const deliveryError = tryRun(() => parseEmailSenderAndDeliverySettings(input.delivery));
  if (deliveryError) return [{ path: "delivery", message: deliveryError }];

  // Templates compile before any sequence: pair each one with a sentinel flow that always fails the same way.
  const sentinel = tryRun(() => compileEmailEditorDraftForDelivery({ ...input, templates: {}, flows: [SENTINEL_FLOW] }));
  const templateErrors: AgentPackageFieldError[] = [];
  for (const [id, template] of Object.entries(input.templates)) {
    const failure = tryRun(() =>
      compileEmailEditorDraftForDelivery({ ...input, templates: { [id]: template }, flows: [SENTINEL_FLOW] }),
    );
    if (failure && failure !== sentinel) templateErrors.push({ path: `templates.${id}`, message: failure });
  }
  if (templateErrors.length) return templateErrors.slice(0, 20);

  // Untouched service workflows are carried into the compiled bundle as-is.
  const base = input.base as { workflows: unknown[]; emails?: unknown; meta?: unknown };
  const flowIds = new Set(input.flows.map((f) => (isObject(f) ? f.id : undefined)));
  const baseErrors: AgentPackageFieldError[] = [];
  base.workflows.forEach((workflow, index) => {
    if (!isObject(workflow) || workflow.legal_class !== "transactional" || flowIds.has(workflow.workflow_id)) return;
    const failure = tryRun(() =>
      validateEmailAutomationRuntimePackage({
        schema: EMAIL_BUNDLE_SCHEMA,
        ...(base.meta ? { meta: base.meta } : {}),
        workflows: [workflow],
        emails: isObject(base.emails) ? base.emails : {},
      }),
    );
    if (failure) baseErrors.push({ path: `base.workflows[${index}]`, message: failure });
  });
  if (baseErrors.length) return baseErrors.slice(0, 20);

  const flowErrors: AgentPackageFieldError[] = [];
  input.flows.forEach((flow, index) => {
    const failure = tryRun(() => compileEmailEditorDraftForDelivery({ ...input, flows: [flow] }));
    if (failure) flowErrors.push({ path: `flows[${index}]`, message: failure });
  });
  const allSame =
    flowErrors.length > 1 &&
    flowErrors.length === input.flows.length &&
    flowErrors.every((e) => e.message === flowErrors[0].message);
  if (flowErrors.length && !allSame) return flowErrors.slice(0, 20);
  return [{ path: "$", message }];
}

/** WhatsApp validator messages often name a step id; point at that node (or the node that references it). */
export function localizeWhatsAppErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isObject(input)) return [{ path: "$", message: "The WhatsApp package must be a JSON object" }];
  const graph = isObject(input.graph) ? input.graph : null;
  const nodes = graph && Array.isArray(graph.nodes) ? graph.nodes : [];
  const ids = nodes.map((n) => (isObject(n) && typeof n.id === "string" ? n.id : ""));
  const unknown = /Unknown step: (\S+)/.exec(message)?.[1];
  if (unknown) {
    const index = nodes.findIndex((n) => isObject(n) && JSON.stringify(n).includes(`"${unknown}"`));
    if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
    return [{ path: "graph", message }];
  }
  const type = /Unsupported step type (\S+)/.exec(message)?.[1];
  if (type) {
    const index = nodes.findIndex((n) => isObject(n) && String(n.type) === type);
    if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
  }
  const words = new Set(message.split(/[^a-z0-9_]+/i));
  const index = ids.findIndex((id) => id && words.has(id));
  if (index >= 0) return [{ path: `graph.nodes[${index}]`, message }];
  return [{ path: "$", message }];
}

/* ---------------------------------------------------------------- importers */

async function importEmailBundleAsDraft(shop: string, bundle: unknown, replace: boolean, version?: number) {
  try {
    validateEmailAutomationRuntimePackage(JSON.parse(JSON.stringify(bundle)));
  } catch (error) {
    const message = errorMessage(error);
    throw new AgentPackageInputError(`The email package is not valid: ${message}`, localizeEmailBundleErrors(bundle, message));
  }
  const repository = new EmailMarketingWorkspaceRepository(shop);
  const current = version ?? (await repository.loadEmailEditorWorkspace()).version;
  return repository.importAgentPackageIntoEmailDraft(current, bundle, replace);
}

async function saveWhatsAppDraftJson(shop: string, bundle: unknown, etag: string | null, importedFrom?: string) {
  const store = new WhatsAppConversationRecordRepository(shop);
  try {
    validateWhatsAppChatbotWorkflowPackage(JSON.parse(JSON.stringify(bundle)));
  } catch (error) {
    const message = errorMessage(error);
    throw new AgentPackageInputError(`The WhatsApp package is not valid: ${message}`, localizeWhatsAppErrors(bundle, message));
  }
  const current = etag ?? (await store.findRecordById<WhatsAppWorkflowDraft>("draft"))?.etag ?? "";
  return saveWhatsAppWorkflowDraft(store, bundle, current, importedFrom ? { importedFrom } : {});
}

const detectKind = (bundle: unknown): AgentPackageKind | null =>
  isObject(bundle) && bundle.schema === EMAIL_BUNDLE_SCHEMA
    ? "email"
    : isObject(bundle) && isObject(bundle.graph) && "messages" in bundle
      ? "whatsapp"
      : null;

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
  const emailRepository = new EmailMarketingWorkspaceRepository(shop);
  const store = new WhatsAppConversationRecordRepository(shop);
  const download = new URL(request.url).searchParams.get("download");
  if (download === "email-draft") {
    const workspace = await emailRepository.loadEmailEditorWorkspace();
    return jsonDownload(shop, `email-draft-v${workspace.version}`, workspace.document);
  }
  if (download === "email-bundle") {
    const workspace = await emailRepository.loadEmailEditorWorkspace();
    let bundle: unknown;
    try {
      bundle = compileEmailEditorDraftForDelivery(workspace.document);
    } catch (error) {
      return new Response(`The email draft does not compile yet: ${errorMessage(error)}`, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
      });
    }
    return jsonDownload(shop, `email-bundle-v${workspace.version}`, bundle);
  }
  if (download === "whatsapp-draft") {
    const draft = await store.findRecordById<WhatsAppWorkflowDraft>("draft");
    if (!draft)
      return new Response("There is no WhatsApp draft yet.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
      });
    return jsonDownload(shop, "whatsapp-draft", draft.bundle);
  }
  if (download) throw new Response("Unknown download", { status: 400 });

  const [workspace, whatsappDraft, publishedPointer] = await Promise.all([
    emailRepository.loadEmailEditorWorkspace(),
    store.findRecordById<WhatsAppWorkflowDraft>("draft"),
    store.findRecordById<{ id: string }>("published"),
  ]);
  const publishedWhatsApp = publishedPointer
    ? await store.findRecordById<PublishedWhatsAppWorkflowRevision>(`revision:${publishedPointer.id}`)
    : null;
  const directories = resolveStarterPackageDirectories();
  return data({
    owner,
    packages: listStarterAgentPackages(),
    starterDirConfigured: !!directories.starterDir,
    email: {
      version: workspace.version,
      text: JSON.stringify(workspace.document, null, 2),
      sequences: workspace.document.flows.length,
      publishedRevision: workspace.publishedRevision,
      active: workspace.active,
    },
    whatsapp: {
      etag: whatsappDraft?.etag ?? "",
      hasDraft: !!whatsappDraft,
      text: whatsappDraft
        ? JSON.stringify(whatsappDraft.bundle, null, 2)
        : publishedWhatsApp
          ? JSON.stringify(publishedWhatsApp.bundle, null, 2)
          : "",
      publishedRevision: publishedWhatsApp
        ? {
            id: publishedWhatsApp.id,
            packageRevision: publishedWhatsApp.bundle.meta?.package_revision ?? null,
            publishedAt: publishedWhatsApp.publishedAt,
          }
        : null,
    },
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
    if (intent === "import-starter") {
      const { entry, bundle } = readStarterAgentPackage(str(form, "id"));
      if (entry.kind === "email") {
        const saved = await importEmailBundleAsDraft(shop, bundle, str(form, "replace") === "yes");
        return ok(`Imported ${entry.file} as email draft version ${saved.version}. Review and publish it in the email editor.`);
      }
      await saveWhatsAppDraftJson(shop, bundle, null, `starter:${entry.file}`);
      return ok(`Imported ${entry.file} as the WhatsApp draft. Review and publish it on the WhatsApp page.`);
    }
    if (intent === "upload") {
      const file = form.get("package");
      if (!file || typeof file === "string" || !file.size) throw new Error("Choose a .json package file to upload.");
      if (file.size > AGENT_PACKAGE_SIZE_LIMITS.email) throw new Error("Packages must be under 5 MB.");
      const name = (file.name || "upload.json").replace(/[^\w.-]/g, "_").slice(0, 120);
      const bundle = parseJsonWithPosition(await file.text());
      const kind = detectKind(bundle);
      if (!kind)
        throw new AgentPackageInputError("This file is not an email or WhatsApp agent package.", [
          { path: "schema", message: `Expected an "${EMAIL_BUNDLE_SCHEMA}" email bundle or a WhatsApp package with a graph` },
        ]);
      if (file.size > AGENT_PACKAGE_SIZE_LIMITS[kind]) throw new Error("WhatsApp packages must be under 2 MB.");
      if (kind === "email") {
        const saved = await importEmailBundleAsDraft(shop, bundle, str(form, "replace") === "yes");
        return ok(`Uploaded ${name} as email draft version ${saved.version}.`);
      }
      await saveWhatsAppDraftJson(shop, bundle, null, `upload:${name}`);
      return ok(`Uploaded ${name} as the WhatsApp draft.`);
    }
    if (intent === "save-raw-email") {
      const version = Number(str(form, "version"));
      if (!Number.isSafeInteger(version) || version < 0) throw new Error("Reload the page before saving.");
      if ((submittedText ?? "").length > 10_000_000) throw new Error("The draft must be under 10 MB.");
      const document = parseJsonWithPosition(submittedText ?? "");
      if (isObject(document) && document.schema === EMAIL_BUNDLE_SCHEMA) {
        const saved = await importEmailBundleAsDraft(shop, document, true, version);
        return ok(`Imported the pasted email bundle as draft version ${saved.version}.`);
      }
      try {
        compileEmailEditorDraftForDelivery(document);
      } catch (error) {
        const message = errorMessage(error);
        throw new AgentPackageInputError(`The email draft is not valid: ${message}`, localizeEmailDraftErrors(document, message));
      }
      const saved = await new EmailMarketingWorkspaceRepository(shop).saveEmailEditorDraft(version, document);
      return ok(`Saved email draft version ${saved.version}.`);
    }
    if (intent === "save-raw-whatsapp") {
      if ((submittedText ?? "").length > AGENT_PACKAGE_SIZE_LIMITS.whatsapp) throw new Error("WhatsApp packages must be under 2 MB.");
      const bundle = parseJsonWithPosition(submittedText ?? "");
      await saveWhatsAppDraftJson(shop, bundle, str(form, "etag"));
      return ok("Saved the WhatsApp draft.");
    }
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
