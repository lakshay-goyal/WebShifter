/** Email Marketing's agent package kind for /app/agent-packages: import, raw-edit and download native email drafts. */
import {
  AgentPackageInputError,
  agentPackageErrorMessage as errorMessage,
  isAgentPackageObject,
  parseJsonWithPosition,
  tryAgentPackageValidation,
  type AgentPackageFieldError,
  type EmailAgentPackageKindProvider,
} from "../agency-setup/agent-package-kinds.server";
import { parseEmailSenderAndDeliverySettings } from "../email-engine/email-sender-and-delivery-settings";
import { EmailMarketingWorkspaceRepository } from "./email-editor-workspace-repository.server";
import { validateEmailAutomationRuntimePackage, validateEmailBundleMeta } from "./email-workflow-package-validation";
import { compileEmailEditorDraftForDelivery } from "./email-template-and-sequence-draft-model";

const EMAIL_BUNDLE_SCHEMA = "agency-email-bundle/v1";
const EMAIL_EDITOR_SCHEMA = "agency-email-editor/v1";
const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/** The first failing workflow in an email bundle, validated one workflow at a time. */
export function localizeEmailBundleErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isAgentPackageObject(input)) return [{ path: "$", message: "An email bundle must be a JSON object" }];
  if (input.schema !== EMAIL_BUNDLE_SCHEMA) return [{ path: "schema", message: `Expected "${EMAIL_BUNDLE_SCHEMA}"` }];
  if (!Array.isArray(input.workflows)) return [{ path: "workflows", message: "Expected an array of workflows" }];
  if (!isAgentPackageObject(input.emails)) return [{ path: "emails", message: "Expected an object of emails by id" }];
  const metaError = tryAgentPackageValidation(() => validateEmailBundleMeta(input.meta));
  if (metaError) return [{ path: "meta", message: metaError }];
  const errors: AgentPackageFieldError[] = [];
  input.workflows.forEach((workflow, index) => {
    const failure = tryAgentPackageValidation(() => validateEmailAutomationRuntimePackage({ ...input, workflows: [workflow] }));
    if (failure) {
      const id = isAgentPackageObject(workflow) && typeof workflow.workflow_id === "string" ? ` (${workflow.workflow_id})` : "";
      errors.push({ path: `workflows[${index}]`, message: `${failure}${id}` });
    }
  });
  return errors.length ? errors.slice(0, 20) : [{ path: "$", message }];
}

const SENTINEL_FLOW = { id: "", name: "", enabled: true, trigger: "", steps: [] };

/** Re-run the draft compiler on reduced copies so a single validator message gets a document path. */
export function localizeEmailDraftErrors(input: unknown, message: string): AgentPackageFieldError[] {
  if (!isAgentPackageObject(input)) return [{ path: "$", message: "The draft must be a JSON object" }];
  if (input.schema !== EMAIL_EDITOR_SCHEMA) return [{ path: "schema", message: `Expected "${EMAIL_EDITOR_SCHEMA}"` }];
  if (!Array.isArray(input.flows) || input.flows.length < 1 || input.flows.length > 30)
    return [{ path: "flows", message: "Expected 1 to 30 sequences" }];
  if (!isAgentPackageObject(input.templates)) return [{ path: "templates", message: "Expected an object of templates by id" }];
  if (!isAgentPackageObject(input.base) || !Array.isArray(input.base.workflows))
    return [{ path: "base.workflows", message: "Expected the agent package's workflows" }];
  const deliveryError = tryAgentPackageValidation(() => parseEmailSenderAndDeliverySettings(input.delivery));
  if (deliveryError) return [{ path: "delivery", message: deliveryError }];

  // Templates compile before any sequence: pair each one with a sentinel flow that always fails the same way.
  const sentinel = tryAgentPackageValidation(() => compileEmailEditorDraftForDelivery({ ...input, templates: {}, flows: [SENTINEL_FLOW] }));
  const templateErrors: AgentPackageFieldError[] = [];
  for (const [id, template] of Object.entries(input.templates)) {
    const failure = tryAgentPackageValidation(() =>
      compileEmailEditorDraftForDelivery({ ...input, templates: { [id]: template }, flows: [SENTINEL_FLOW] }),
    );
    if (failure && failure !== sentinel) templateErrors.push({ path: `templates.${id}`, message: failure });
  }
  if (templateErrors.length) return templateErrors.slice(0, 20);

  // Untouched service workflows are carried into the compiled bundle as-is.
  const base = input.base as { workflows: unknown[]; emails?: unknown; meta?: unknown };
  const flowIds = new Set(input.flows.map((f) => (isAgentPackageObject(f) ? f.id : undefined)));
  const baseErrors: AgentPackageFieldError[] = [];
  base.workflows.forEach((workflow, index) => {
    if (!isAgentPackageObject(workflow) || workflow.legal_class !== "transactional" || flowIds.has(workflow.workflow_id)) return;
    const failure = tryAgentPackageValidation(() =>
      validateEmailAutomationRuntimePackage({
        schema: EMAIL_BUNDLE_SCHEMA,
        ...(base.meta ? { meta: base.meta } : {}),
        workflows: [workflow],
        emails: isAgentPackageObject(base.emails) ? base.emails : {},
      }),
    );
    if (failure) baseErrors.push({ path: `base.workflows[${index}]`, message: failure });
  });
  if (baseErrors.length) return baseErrors.slice(0, 20);

  const flowErrors: AgentPackageFieldError[] = [];
  input.flows.forEach((flow, index) => {
    const failure = tryAgentPackageValidation(() => compileEmailEditorDraftForDelivery({ ...input, flows: [flow] }));
    if (failure) flowErrors.push({ path: `flows[${index}]`, message: failure });
  });
  const allSame =
    flowErrors.length > 1 &&
    flowErrors.length === input.flows.length &&
    flowErrors.every((e) => e.message === flowErrors[0].message);
  if (flowErrors.length && !allSame) return flowErrors.slice(0, 20);
  return [{ path: "$", message }];
}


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

export const emailAgentPackageKind: EmailAgentPackageKindProvider = {
  kind: "email",
  detect: (bundle) => isAgentPackageObject(bundle) && bundle.schema === EMAIL_BUNDLE_SCHEMA,
  async loadState(shop) {
    const workspace = await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace();
    return {
      version: workspace.version,
      text: JSON.stringify(workspace.document, null, 2),
      sequences: workspace.document.flows.length,
      publishedRevision: workspace.publishedRevision,
      active: workspace.active,
    };
  },
  async download(shop, name) {
    if (name !== "email-draft" && name !== "email-bundle") return null;
    const workspace = await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace();
    if (name === "email-draft") return { filename: `email-draft-v${workspace.version}`, body: workspace.document };
    try {
      return { filename: `email-bundle-v${workspace.version}`, body: compileEmailEditorDraftForDelivery(workspace.document) };
    } catch (error) {
      return new Response(`The email draft does not compile yet: ${errorMessage(error)}`, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
      });
    }
  },
  async importAsDraft(shop, bundle, { replace }) {
    const saved = await importEmailBundleAsDraft(shop, bundle, replace);
    return { draft: `email draft version ${saved.version}`, review: "Review and publish it in the email editor." };
  },
  async saveRawDraft(shop, text, form) {
    const version = Number(str(form, "version"));
    if (!Number.isSafeInteger(version) || version < 0) throw new Error("Reload the page before saving.");
    if (text.length > 10_000_000) throw new Error("The draft must be under 10 MB.");
    const document = parseJsonWithPosition(text);
    if (isAgentPackageObject(document) && document.schema === EMAIL_BUNDLE_SCHEMA) {
      const saved = await importEmailBundleAsDraft(shop, document, true, version);
      return `Imported the pasted email bundle as draft version ${saved.version}.`;
    }
    try {
      compileEmailEditorDraftForDelivery(document as never);
    } catch (error) {
      const message = errorMessage(error);
      throw new AgentPackageInputError(`The email draft is not valid: ${message}`, localizeEmailDraftErrors(document, message));
    }
    const saved = await new EmailMarketingWorkspaceRepository(shop).saveEmailEditorDraft(version, document as never);
    return `Saved email draft version ${saved.version}.`;
  },
};
