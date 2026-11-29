/** Validate editor content/design and compile saved drafts into supported delivery workflows. */
import {
  createEmptyEmailSenderSettings,
  parseEmailSenderAndDeliverySettings,
  type EmailSenderAndDeliverySettings,
} from "../email-engine/email-sender-and-delivery-settings";
import type { EmailRuntimeValues } from "./email-runtime-template-renderer";
import {
  validateEmailAutomationRuntimePackage,
  renderEmailTemplateWithCustomerValues,
  parseEmailSequenceDelayInMilliseconds,
  SUPPORTED_EMAIL_AUTOMATION_EVENTS,
  EMAIL_RECOVERY_AUTOMATION_EVENTS,
  type EmailAutomationRuntimePackage,
  type EmailAutomationWorkflowDefinition,
} from "./email-workflow-package-validation";
import {
  EMAIL_ORDER_EXIT_CONDITION,
  EMAIL_TRIGGER_PROFILES,
} from "./email-runtime-profile";
export type EmailTemplateDesignSettings = {
  background: string;
  surface: string;
  text: string;
  accent: string;
  font: string;
  width: number;
  radius: number;
  align: "left" | "center";
  logoUrl: string;
  logoAlt: string;
};
export type EmailTemplateContentBlock = {
  id: string;
  type: "heading" | "paragraph" | "button" | "image" | "divider";
  text?: string;
  url?: string;
  alt?: string;
};
export type EditableEmailTemplate = {
  mode: "html" | "designer";
  subject: string;
  html: string;
  text: string;
  design: EmailTemplateDesignSettings;
  blocks: EmailTemplateContentBlock[];
};
export type EditableEmailSequenceStep = {
  id: string;
  type: "wait" | "send_email";
  seconds?: number;
  emailId?: string;
};
export type EditableEmailSequence = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: string;
  steps: EditableEmailSequenceStep[];
};
export type EmailMarketingEditorDraft = {
  schema: "agency-email-editor/v1";
  delivery: EmailSenderAndDeliverySettings;
  base: EmailAutomationRuntimePackage;
  templates: Record<string, EditableEmailTemplate>;
  flows: EditableEmailSequence[];
};
export const DEFAULT_EMAIL_TEMPLATE_DESIGN: EmailTemplateDesignSettings = {
  background: "#f4f4f5",
  surface: "#ffffff",
  text: "#202223",
  accent: "#3158c9",
  font: "Arial, Helvetica, sans-serif",
  width: 600,
  radius: 4,
  align: "left",
  logoUrl: "",
  logoAlt: "",
};
const ident = /^[a-zA-Z0-9_-]{1,100}$/;
const validId = (x: unknown): x is string =>
  typeof x === "string" &&
  ident.test(x) &&
  !["__proto__", "constructor", "prototype"].includes(x);
const cloneEmailEditorDocument = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const escapeEmailHtmlValue = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const escapeEmailTemplateHtml = (s: string) =>
  s
    .split(/({{[^{}]*}})/g)
    .map((part) => (part.startsWith("{{") ? part : escapeEmailHtmlValue(part)))
    .join("");
export function createEmptyEmailMarketingDraft(): EmailMarketingEditorDraft {
  return {
    schema: "agency-email-editor/v1",
    delivery: createEmptyEmailSenderSettings(),
    base: { schema: "agency-email-bundle/v1", workflows: [], emails: {} },
    templates: {},
    flows: [],
  };
}
export function createEmailEditorDraftFromAgentPackage(
  input: unknown,
): EmailMarketingEditorDraft {
  const bundle = validateEmailAutomationRuntimePackage(
    cloneEmailEditorDocument(input),
  );
  const doc = createEmptyEmailMarketingDraft();
  doc.base = bundle;
  doc.delivery = parseEmailSenderAndDeliverySettings(
    bundle.delivery || createEmptyEmailSenderSettings(),
  );
  for (const w of bundle.workflows) {
    // Service notifications are carried through unchanged in `base`; the editor manages marketing sequences.
    if (w.legal_class !== "commercial") continue;
    const steps: EditableEmailSequenceStep[] = [];
    let next = w.start_at;
    for (let i = 0; i < 30; i++) {
      const s = w.steps.find((s) => s.id === next)!;
      if (s.type === "exit") break;
      steps.push(
        s.type === "wait"
          ? {
              id: s.id,
              type: "wait",
              seconds:
                parseEmailSequenceDelayInMilliseconds(s.duration!) / 1000,
            }
          : { id: s.id, type: "send_email", emailId: s.email_id },
      );
      next = s.next!;
    }
    doc.flows.push({
      id: w.workflow_id,
      name:
        (w as EmailAutomationWorkflowDefinition & { name?: string }).name ||
        w.workflow_id,
      enabled:
        (w as EmailAutomationWorkflowDefinition & { enabled?: boolean })
          .enabled !== false,
      trigger: w.trigger.event,
      steps,
    });
  }
  for (const [id, email] of Object.entries(bundle.emails)) {
    if (!validId(id)) throw Error("Invalid email ID");
    doc.templates[id] = {
      mode: "html",
      ...email,
      design: { ...DEFAULT_EMAIL_TEMPLATE_DESIGN },
      blocks: [],
    };
  }
  return doc;
}
function validateEmailEditorText(x: unknown, max = 20000): string {
  if (typeof x !== "string" || x.length > max)
    throw Error("Text is missing or too long");
  return x;
}
function validateEmailEditorLinkUrl(x: unknown): string {
  const s = validateEmailEditorText(x, 2000);
  if (/^{{\s*[a-z][a-z0-9_.]*\s*\|\s*url\s*}}$/.test(s)) return s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw Error("Use an HTTPS URL or a complete URL variable.");
  }
  if (u.protocol !== "https:" || u.username || u.password)
    throw Error("Use an HTTPS URL without credentials.");
  return s;
}
function validateEmailTemplateHtmlSafety(html: string) {
  let decoded = html;
  for (let i = 0; i < 3; i++)
    decoded = decoded
      .replace(/&#(?:x([\da-f]+)|(\d+));?/gi, (_, hex, dec) =>
        String.fromCodePoint(
          Math.min(0x10ffff, parseInt(hex || dec, hex ? 16 : 10)),
        ),
      )
      .replace(/&(?:colon|tab|newline);/gi, (m) =>
        m.toLowerCase() === "&colon;" ? ":" : " ",
      );
  if (
    /<\s*\/?\s*(?:script|iframe|object|embed|form|input|button|textarea|select|svg|math|video|audio|base|link)\b/i.test(
      decoded,
    ) ||
    /\bon[\w:-]+\s*=/i.test(decoded) ||
    /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html|@import|expression\s*\(|-moz-binding|behavior\s*:/i.test(
      decoded,
    ) ||
    /<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(decoded)
  )
    throw Error(
      "Email HTML contains executable or unsupported active content.",
    );
  for (const match of decoded.matchAll(/url\s*\(([^)]*)\)/gi)) {
    const value = match[1].trim().replace(/^['"]|['"]$/g, "");
    if (!/^(https:|data:image\/)/i.test(value) || value.includes("\\"))
      throw Error("CSS resource URLs must use HTTPS.");
  }
  for (const match of decoded.matchAll(
    /\b(?:href|src|background)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
  )) {
    const value = match[1] ?? match[2] ?? match[3];
    if (value.includes("{{")) {
      if (!/^{{\s*[a-z][a-z0-9_.]*\s*\|\s*url\s*}}$/.test(value))
        throw Error(
          "URL variables must use the URL filter as the complete attribute value.",
        );
    } else if (
      value &&
      !/^(https:\/\/|mailto:|tel:|#|data:image\/)/i.test(value)
    )
      throw Error("Email resource attributes need safe absolute URLs.");
  }
  return html;
}
function validateEmailTemplateDesign(
  value: EmailTemplateDesignSettings,
): EmailTemplateDesignSettings {
  const d = { ...value };
  for (const k of ["background", "surface", "text", "accent"] as const)
    if (!/^#[0-9a-f]{6}$/i.test(d[k] || ""))
      throw Error("Choose six-digit hex colors.");
  if (
    ![
      "Arial, Helvetica, sans-serif",
      "Georgia, serif",
      "Verdana, Geneva, sans-serif",
    ].includes(d.font)
  )
    throw Error("Unsupported email-safe font");
  if (
    !Number.isInteger(d.width) ||
    d.width < 320 ||
    d.width > 800 ||
    !Number.isInteger(d.radius) ||
    d.radius < 0 ||
    d.radius > 32 ||
    !["left", "center"].includes(d.align)
  )
    throw Error("Invalid template dimensions or alignment");
  if (d.logoUrl) validateEmailEditorLinkUrl(d.logoUrl);
  validateEmailEditorText(d.logoAlt, 200);
  return d;
}
const footerText =
  "{{ store.name }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}\nEmail preferences: {{ preferences_url | url }}";
function compileEditableEmailTemplate(
  t: EditableEmailTemplate,
  commercialFooter = true,
) {
  if (!["html", "designer"].includes(t.mode))
    throw Error("Choose an editor mode");
  const subject = validateEmailEditorText(t.subject, 150);
  if (!subject.trim() || /[\r\n]/.test(subject))
    throw Error("Enter a subject without line breaks");
  if (t.mode === "html") {
    const html = validateEmailTemplateHtmlSafety(
      validateEmailEditorText(t.html, 500000),
    );
    let plain = validateEmailEditorText(t.text, 500000);
    if (!html || !plain.trim()) throw Error("HTML and plain text are required");
    if (
      ![
        "store.name",
        "store.postal_address",
        "unsubscribe_url",
        "preferences_url",
      ].every((v) => plain.includes("{{ " + v)) &&
      commercialFooter
    )
      plain += "\n\n" + footerText;
    return { subject, html, text: plain };
  }
  const d = validateEmailTemplateDesign(t.design);
  if (!Array.isArray(t.blocks) || !t.blocks.length || t.blocks.length > 30)
    throw Error("Add between 1 and 30 content blocks");
  let body = "",
    plain = "";
  for (const b of t.blocks) {
    if (!validId(b.id)) throw Error("Invalid content block");
    const words = escapeEmailTemplateHtml(
      validateEmailEditorText(b.text || ""),
    );
    switch (b.type) {
      case "heading":
        body += `<h1 style="font-size:28px;line-height:1.25;margin:0 0 20px">${words}</h1>`;
        plain += validateEmailEditorText(b.text || "") + "\n\n";
        break;
      case "paragraph":
        body += `<p style="font-size:16px;line-height:1.6;margin:0 0 20px">${words.replace(/\n/g, "<br>")}</p>`;
        plain += validateEmailEditorText(b.text || "") + "\n\n";
        break;
      case "button":
        body += `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:20px ${d.align === "center" ? "auto" : "0"}"><tr><td bgcolor="${d.accent}" style="border-radius:${d.radius}px"><a href="${escapeEmailHtmlValue(validateEmailEditorLinkUrl(b.url))}" style="display:inline-block;color:#ffffff;text-decoration:none;padding:14px 24px;font:600 16px ${d.font};border-radius:${d.radius}px">${words}</a></td></tr></table>`;
        plain +=
          validateEmailEditorText(b.text || "") +
          ": " +
          validateEmailEditorLinkUrl(b.url) +
          "\n\n";
        break;
      case "image":
        body += `<img src="${escapeEmailHtmlValue(validateEmailEditorLinkUrl(b.url))}" alt="${escapeEmailHtmlValue(validateEmailEditorText(b.alt, 300))}" width="${d.width - 64}" style="display:block;width:100%;height:auto;margin:0 0 20px">`;
        plain += validateEmailEditorText(b.alt, 300) + "\n\n";
        break;
      case "divider":
        body +=
          '<hr style="border:0;border-top:1px solid #d6d6d6;margin:24px 0">';
        break;
      default:
        throw Error("Unsupported content block");
    }
  }
  const logo = d.logoUrl
    ? `<img src="${escapeEmailHtmlValue(d.logoUrl)}" alt="${escapeEmailHtmlValue(d.logoAlt)}" width="160" style="max-width:160px;height:auto;margin-bottom:24px">`
    : '<p style="font-weight:bold;margin:0 0 24px">{{ store.name }}</p>';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeEmailTemplateHtml(subject)}</title></head><body style="margin:0;background:${d.background};color:${d.text};font-family:${d.font}"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${d.background}"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="${d.width}" cellspacing="0" cellpadding="0" style="width:100%;max-width:${d.width}px;background:${d.surface};border-radius:${d.radius}px"><tr><td style="padding:32px;text-align:${d.align};color:${d.text}">${logo}${body}<p style="font-size:12px;line-height:1.6;margin-top:32px">{{ store.name }}<br>{{ store.postal_address }}<br><a href="{{ unsubscribe_url | url }}" style="color:${d.text}">Unsubscribe</a> · <a href="{{ preferences_url | url }}" style="color:${d.text}">Email preferences</a></p></td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text: plain + footerText };
}
export function compileEmailEditorDraftForDelivery(
  input: unknown,
): EmailAutomationRuntimePackage {
  const d = cloneEmailEditorDocument(input) as EmailMarketingEditorDraft;
  if (
    !d ||
    d.schema !== "agency-email-editor/v1" ||
    !Array.isArray(d.flows) ||
    d.flows.length < 1 ||
    d.flows.length > 30 ||
    !d.templates ||
    !d.base ||
    !Array.isArray(d.base.workflows) ||
    JSON.stringify(d).length > 10000000
  )
    throw Error("Invalid email draft");
  const emails: EmailAutomationRuntimePackage["emails"] = Object.create(null);
  const flowTemplateIds = new Set(
    d.flows.flatMap((f) =>
      Array.isArray(f?.steps) ? f.steps.map((s) => s?.emailId) : [],
    ),
  );
  const serviceOnlyTemplateIds = new Set(
    d.base.workflows
      .filter((w) => w?.legal_class === "transactional")
      .flatMap((w) => (Array.isArray(w.steps) ? w.steps : []))
      .map((s) => s?.email_id)
      .filter(
        (id): id is string =>
          typeof id === "string" && !flowTemplateIds.has(id),
      ),
  );
  for (const [id, t] of Object.entries(d.templates)) {
    if (!validId(id)) throw Error("Invalid template ID");
    // Service-only templates (sent solely by carried transactional workflows) keep their text without the
    // commercial unsubscribe/postal footer, whose variables those workflows do not declare.
    emails[id] = compileEditableEmailTemplate(
      t,
      !serviceOnlyTemplateIds.has(id),
    );
  }
  if (Object.keys(emails).length > 100) throw Error("Too many templates");
  const workflows: EmailAutomationWorkflowDefinition[] = d.flows.map((f) => {
    if (
      !validId(f.id) ||
      typeof f.enabled !== "boolean" ||
      !SUPPORTED_EMAIL_AUTOMATION_EVENTS.includes(f.trigger) ||
      !Array.isArray(f.steps) ||
      !f.steps.length ||
      f.steps.length > 29
    )
      throw Error("Invalid workflow");
    validateEmailEditorText(f.name, 200);
    const base = d.base.workflows.find((w) => w.workflow_id === f.id);
    if (!base || base.legal_class !== "commercial")
      throw Error(
        "Marketing workflows require an existing commercial definition",
      );
    const profile = EMAIL_TRIGGER_PROFILES[f.trigger];
    const scope = profile.scope,
      recovery = EMAIL_RECOVERY_AUTOMATION_EVENTS.includes(f.trigger),
      sameTrigger = base.trigger?.event === f.trigger;
    const derivation =
      sameTrigger && base.trigger.derivation
        ? base.trigger.derivation
        : undefined;
    if (
      profile.derivation &&
      typeof profile.derivation === "object" &&
      profile.derivation.required &&
      !derivation
    )
      throw Error(
        `${f.trigger} needs its ${profile.derivation.field} setting from an agent package; keep the sequence's original trigger.`,
      );
    let total = 0,
      lastWasSend = false;
    const ids = new Set<string>();
    const steps = f.steps.map((s, i) => {
      if (!validId(s.id) || s.id === "end" || ids.has(s.id))
        throw Error("Step IDs must be unique");
      ids.add(s.id);
      const next = f.steps[i + 1]?.id || "end";
      if (s.type === "wait") {
        const seconds = s.seconds!;
        if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2592000)
          throw Error("Waits must be 1 second to 30 days");
        total += seconds;
        lastWasSend = false;
        return {
          id: s.id,
          type: "wait" as const,
          duration: `PT${seconds}S`,
          next,
        };
      }
      if (
        s.type !== "send_email" ||
        !validId(s.emailId) ||
        !Object.hasOwn(emails, s.emailId)
      )
        throw Error("Choose a template for each email step");
      if (lastWasSend) throw Error("Put a wait between email steps");
      lastWasSend = true;
      return {
        id: s.id,
        type: "send_email" as const,
        email_id: s.emailId,
        next,
      };
    });
    if (!f.steps.some((s) => s.type === "send_email"))
      throw Error("A workflow needs at least one email");
    if (
      total > 2592000 ||
      (base.max_duration &&
        total > parseEmailSequenceDelayInMilliseconds(base.max_duration) / 1000)
    )
      throw Error("Sequence exceeds its maximum duration");
    const entry: EmailAutomationWorkflowDefinition["entry"] = {
      dedupe_key: scope + ".id",
      reentry: { policy: "once_per_subject", scope: "subject" },
    };
    if (profile.entryFilter === "line_items_count_gt_0")
      entry.filter = {
        all: [{ fact: scope + ".line_items_count", op: "gt", value: 0 }],
      };
    const displayed = f.steps
      .filter((s) => s.type === "send_email")
      .map((s) => JSON.stringify(emails[s.emailId!]))
      .join("");
    const variables = [...(base.variables || [])].filter((v) => {
      const prefix = v.path.split(".")[0];
      if (
        ["cart", "checkout", "order", "fulfillment", "inventory", "product"].includes(prefix) &&
        prefix !== scope
      ) {
        if (
          new RegExp(
            "{{\\s*" + v.path.replaceAll(".", "\\.") + "(?:\\s|[|}])",
          ).test(displayed)
        )
          throw Error(
            "Template variable " +
              v.path +
              " requires a compatible trigger. Update the template or choose its original event.",
          );
        return false;
      }
      return true;
    });
    for (const [path, type] of [
      ["store.name", "string"],
      ["store.url", "url"],
      ["store.postal_address", "string"],
      ["customer.id", "string"],
      ["customer.first_name", "string"],
      ["unsubscribe_url", "url"],
      ["preferences_url", "url"],
      [scope + ".id", "string"],
      ...(recovery
        ? [
            [scope + ".line_items_count", "number"],
            [scope + ".recovery_url", "url"],
          ]
        : []),
    ] as string[][]) {
      if (!variables.some((v) => v.path === path))
        variables.push({
          path,
          type,
          required: path !== "customer.first_name",
          ...(path === "customer.first_name" ? { fallback: "there" } : {}),
        });
    }
    return {
      ...base,
      variables,
      name: f.name,
      enabled: f.enabled,
      trigger: { event: f.trigger, ...(derivation ? { derivation } : {}) },
      entry,
      guard: {
        all: [
          { fact: "consent.marketing_email", op: "eq", value: true },
          { fact: "recipient.suppressed", op: "eq", value: false },
        ],
      },
      suppression: { states: ["unsubscribed", "bounced", "complained"] },
      exit_conditions: !profile.orderExit
        ? []
        : sameTrigger && base.exit_conditions?.length
          ? base.exit_conditions
          : recovery
        ? [
            {
              id: "order_placed",
              when: EMAIL_ORDER_EXIT_CONDITION,
              outcome: "converted",
            },
          ]
        : [],
      error_handling: base.error_handling
        ? {
            ...base.error_handling,
            idempotency_key: `{workflow_id}:{step_id}:{${scope}.id}`,
          }
        : undefined,
      start_at: steps[0].id,
      steps: [...steps, { id: "end", type: "exit" as const }],
      status: "validated",
    } as EmailAutomationWorkflowDefinition;
  });
  const edited = new Set(workflows.map((w) => w.workflow_id));
  for (const w of d.base.workflows)
    if (w.legal_class === "transactional" && !edited.has(w.workflow_id))
      workflows.push(w);
  const bundle = validateEmailAutomationRuntimePackage({
    schema: "agency-email-bundle/v1",
    ...(d.base.meta ? { meta: d.base.meta } : {}),
    workflows,
    emails,
    delivery: parseEmailSenderAndDeliverySettings(d.delivery),
  });
  if (JSON.stringify(bundle).length > 5000000)
    throw Error("Published package must be under 5 MB");
  return bundle;
}
export function renderEmailTemplateDraftPreview(input: unknown, id: string) {
  const b = compileEmailEditorDraftForDelivery(input);
  const w = b.workflows.find((w) => w.steps.some((s) => s.email_id === id));
  if (!w) throw Error("Choose a template used in a workflow");
  const delivery = parseEmailSenderAndDeliverySettings(
    (input as EmailMarketingEditorDraft).delivery,
  );
  const values: EmailRuntimeValues = {
    "store.currency": "USD",
    "store.timezone": delivery.timezone || "UTC",
    "store.name": delivery.storeName || "Your store",
    "store.postal_address":
      delivery.postalAddress || "[Preview postal address]",
    "store.url": delivery.storeUrl || "https://example.org",
    "customer.id": "preview_customer",
    "customer.email": "preview@example.org",
    "customer.first_name": "Sam",
    unsubscribe_url: "https://example.org/unsubscribe",
    preferences_url: "https://example.org/preferences",
  };
  for (const v of w.variables || []) {
    if (values[v.path]) continue;
    if (v.type === "array") {
      values[v.path] = [
        {
          title: "Preview product",
          variant_title: "Default",
          quantity: "1",
          price: "19.99",
          image_url: "https://example.org/preview.jpg",
          url: "https://example.org/products/preview",
        },
      ];
      continue;
    }
    if (/\.currency$/.test(v.path)) {
      values[v.path] = "USD";
      continue;
    }
    if (/(price|_at|_date)$/.test(v.path) && !v.fallback) {
      values[v.path] = /price$/.test(v.path) ? "19.99" : "2026-01-01T00:00:00Z";
      continue;
    }
    values[v.path] =
        v.fallback ||
        (v.type === "url"
          ? "https://example.org/preview"
          : v.type === "number" || v.type === "money"
            ? "1"
            : v.type === "date"
              ? "2026-01-01T00:00:00Z"
              : "Preview");
  }
  const t = b.emails[id];
  return {
    subject: renderEmailTemplateWithCustomerValues(t.subject, values, false),
    html: renderEmailTemplateWithCustomerValues(t.html, values, true),
    text: renderEmailTemplateWithCustomerValues(t.text, values, false),
  };
}
