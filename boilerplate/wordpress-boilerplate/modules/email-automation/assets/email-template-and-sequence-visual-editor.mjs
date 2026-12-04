/** Render and edit email content, design, sender settings and sequences in the client browser. */
/** Shared merchant editor. The server owns validation, sanitising, persistence and publication. */
const escapeEmailEditorHtml = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const cloneEmailEditorDocument = (x) => JSON.parse(JSON.stringify(x));
const createEmailEditorRecordId = (p) =>
  p + "_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
const DEFAULT_EMAIL_EDITOR_DESIGN = {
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
const events = [
  "customer.login",
  "customer.created",
  "customer.subscribed",
  "cart.abandoned",
  "checkout.abandoned",
  "order.placed",
  "fulfillment.shipped",
  "customer.inactive",
  "customer.unengaged",
  "customer.birthday",
  "inventory.back_in_stock",
  "product.viewed",
];
const EMAIL_EVENT_LABELS = {
  "customer.login": "Customer signs in",
  "customer.created": "Customer account created",
  "customer.subscribed": "Customer subscribes",
  "cart.abandoned": "Cart left behind",
  "checkout.abandoned": "Checkout left behind",
  "order.placed": "Order placed",
  "fulfillment.shipped": "Order shipped",
  "customer.inactive": "Customer inactive",
  "customer.unengaged": "Customer stops opening emails",
  "customer.birthday": "Customer birthday",
  "inventory.back_in_stock": "Product back in stock",
  "product.viewed": "Product viewed",
};
/** Readable wait units. The stored value is always whole seconds. */
const EMAIL_DURATION_UNITS = [
  [86400, "Days"],
  [3600, "Hours"],
  [60, "Minutes"],
  [1, "Seconds"],
];
const largestEmailDurationUnit = (seconds) =>
  EMAIL_DURATION_UNITS.find(([unit]) => seconds > 0 && seconds % unit === 0)?.[0] ||
  1;
const describeEmailDuration = (seconds) => {
  const unit = largestEmailDurationUnit(Number(seconds) || 0),
    amount = (Number(seconds) || 0) / unit,
    name = EMAIL_DURATION_UNITS.find(([u]) => u === unit)[1].toLowerCase();
  return `${amount} ${amount === 1 ? name.slice(0, -1) : name}`;
};
/** Footer links every marketing email must keep; their destinations are not editable from content blocks. */
const isRequiredEmailFooterLink = (href) =>
  /unsubscribe_url|preferences_url/.test(href || "");
const css = `.ae{font:14px/1.5 Arial,sans-serif;color:#202223}.ae *{box-sizing:border-box}.ae [hidden]{display:none!important}.ae .bar,.ae .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ae .bar{justify-content:space-between;padding:16px;background:#fff;border:1px solid #dcdcde;border-radius:6px}.ae .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;margin-top:18px}.ae .card{padding:18px;border:1px solid #dcdcde;border-radius:6px;background:#fff;min-width:0}.ae h2{font-size:18px;margin:0 0 14px}.ae h3{font-size:15px;margin:12px 0}.ae label{display:block;margin:10px 0}.ae input:not([type=checkbox]),.ae select,.ae textarea{font:inherit;display:block;width:100%;max-width:100%;min-width:0;padding:9px;border:1px solid #999;border-radius:4px;background:white;color:#202223}.ae input[type=color]{height:42px;padding:4px}.ae textarea{min-height:85px}.ae textarea.code{font:12px/1.5 monospace;min-height:230px}.ae button{font:600 13px Arial;min-height:38px;padding:8px 13px;background:#fff;border:1px solid #aaa;border-radius:4px;color:#202223;cursor:pointer}.ae button.primary{background:#234ea6;color:white;border-color:#234ea6}.ae button:disabled{opacity:.5;cursor:default}.ae :focus-visible{outline:3px solid #005bd3;outline-offset:2px}.ae small,.ae .help{color:#62666a}.ae .steps{padding:0;list-style:none}.ae .step{position:relative;padding:12px;margin:0 0 24px;border:1px solid #dcdcde;background:#fff;border-radius:6px}.ae .step:not(:last-child):after{content:'↓';position:absolute;bottom:-23px;left:22px;color:#234ea6}.ae .step summary{display:flex;align-items:center;gap:12px}.ae .step summary small{display:block;font-weight:400}.ae .step-number{display:grid;place-items:center;width:28px;height:28px;flex-shrink:0;border-radius:6px;background:#eef2fb;color:#234ea6}.ae .block{padding:12px;margin:8px 0;border:1px solid #ddd;background:#fafafa;border-radius:4px}.ae .status:empty{display:none}.ae .status{margin-top:12px;padding:8px 10px;border-radius:4px}.ae .error{color:#b01818;background:#fcf0f1}.ae .success{color:#11603b;background:#edfaef}.ae .cols{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ae iframe{width:100%;height:600px;border:1px solid #ddd;background:white}.ae .full{grid-column:1/-1}.ae code{word-break:break-all}.ae .warning{background:#fff5db;padding:10px}.ae .inline{display:inline-flex;gap:8px;align-items:center}.ae .inline input{display:inline;width:auto}.ae details{border:1px solid #dcdcde;padding:12px;border-radius:4px;margin:12px 0;background:#fff}.ae summary{cursor:pointer;font-weight:600}.ae .ae-tabs{display:flex;gap:22px;border-bottom:1px solid #dcdcde;margin:18px 0}.ae .ae-tabs button{background:none;border:0;border-bottom:3px solid transparent;border-radius:0;padding:10px 0;color:#50575e}.ae .ae-tabs button[aria-pressed=true]{border-bottom-color:#234ea6;color:#234ea6}.ae .ae-library{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.ae .ae-template{overflow:hidden;border:1px solid #dcdcde;border-radius:6px;background:#fff}.ae .ae-template-preview{height:190px;overflow:hidden;background:#f0f0f1;padding:12px 12px 0;pointer-events:none}.ae .ae-template-preview iframe{height:620px;width:200%;max-width:none;transform:scale(.5);transform-origin:top left;pointer-events:none}.ae .ae-template-copy{padding:14px}.ae .ae-template h3{margin:0 0 6px;overflow-wrap:anywhere}.ae .ae-template-copy p{font-size:12px;color:#62666a;margin:0 0 12px}.ae .ae-template button{width:100%}.ae .ae-library-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 18px}.ae .ae-library-toolbar h2{margin:0}.ae .ae-library-toolbar p{margin:4px 0 0}.ae .ae-empty{padding:40px;text-align:center;background:#fff;border:1px dashed #c3c4c7;border-radius:6px}.ae .ae-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:18px;align-items:start}.ae .ae-preview-panel{background:#f0f0f1;padding:16px;border:1px solid #dcdcde;border-radius:6px;min-width:0}.ae .ae-editing-label{display:flex;align-items:center;gap:9px;margin-bottom:14px}.ae .ae-text-button{border:0;padding:5px;background:none;color:#234ea6}.ae .ae-hint{background:#eef2fb;border-radius:4px;padding:10px;margin:12px 0}.ae .ae-chip{display:inline-block;padding:2px 6px;background:#eef2fb;color:#234ea6;font-size:11px;border-radius:3px}.ae .ae-review-steps{display:flex;gap:12px;flex-wrap:wrap;color:#62666a;margin:12px 0}.ae .ae-review-steps strong{color:#234ea6}@media(max-width:1150px){.ae .ae-library{grid-template-columns:repeat(2,minmax(0,1fr))}.ae .ae-workbench{grid-template-columns:1fr}}@media(max-width:800px){.ae .grid{grid-template-columns:minmax(0,1fr)}.ae .cols{grid-template-columns:1fr}.ae .bar{align-items:flex-start}.ae .ae-tabs{overflow:auto}.ae .ae-tabs button{white-space:nowrap}}@media(max-width:480px){.ae .ae-library{grid-template-columns:1fr}}`;
/**
 * @param {HTMLElement} root
 * @param {object} initial Workspace state from the server.
 * @param {string} endpoint Nonce-protected admin-post URL.
 * @param {{senderSettingsUrl?: string}} [mountOptions]
 */
export function mountEmailTemplateAndSequenceEditor(
  root,
  initial,
  endpoint,
  mountOptions = {},
) {
  let state = cloneEmailEditorDocument(initial),
    doc = cloneEmailEditorDocument(initial.document),
    flowId = doc.flows[0]?.id || "",
    emailId = Object.keys(doc.templates)[0] || "",
    dirty = false,
    busy = false,
    notice = "";
  let preview = null,
    previewEmailId = "",
    view = "templates",
    editing = false,
    importedDraftCopy = null;
  const senderSettingsUrl =
    mountOptions.senderSettingsUrl || "admin.php?page=agency-agents&tab=email";
  /** Visible text nodes of an imported HTML template, in document order. Indexes are stable until the HTML changes. */
  function importedCopy(html) {
    const parsed = new DOMParser().parseFromString(html || "", "text/html");
    const walker = parsed.createTreeWalker(parsed.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (
        /[\p{L}\p{N}]/u.test(node.textContent.trim()) &&
        !node.parentElement.closest("style,script,noscript") &&
        node.parentElement.closest("h1,h2,h3,h4,p,a,li,td,div,span")
      )
        nodes.push(node);
    }
    return { parsed, nodes };
  }
  const serializeImportedCopy = (parsed) =>
    "<!doctype html>\n" + parsed.documentElement.outerHTML;
  const readableId = (id) => id.replace(/^em_/, "").replaceAll("_", " ");
  const templateUsage = (id) =>
    doc.flows
      .filter((f) => f.steps.some((s) => s.emailId === id))
      .map((f) => f.name);
  const options = (values, value) =>
    values
      .map(
        (v) =>
          `<option value="${escapeEmailEditorHtml(v)}" ${v === value ? "selected" : ""}>${escapeEmailEditorHtml(v)}</option>`,
      )
      .join("");
  const input = (label, path, value, type = "text") =>
    `<label>${escapeEmailEditorHtml(label)}<input data-field="${path}" type="${type}" value="${escapeEmailEditorHtml(value)}"></label>`;
  const textarea = (label, path, value, code = false) =>
    `<label>${escapeEmailEditorHtml(label)}<textarea data-field="${path}" class="${code ? "code" : ""}">${escapeEmailEditorHtml(value)}</textarea></label>`;
  const button = (action, label, attrs = "") =>
    `<button type="button" data-action="${action}" ${attrs}>${label}</button>`;
  const tab = (id, label) =>
    button("view", label, `data-view="${id}" aria-pressed="${view === id}"`);
  /** Amount + unit controls; updateEmailEditorFieldValue converts both back to whole seconds. */
  const durationInput = (label, key, seconds) => {
    const unit = largestEmailDurationUnit(Number(seconds) || 0);
    return `<div class="cols">${input(label, `${key}.amount`, (Number(seconds) || 0) / unit, "number")}<label>Time unit<select data-field="${key}.unit">${EMAIL_DURATION_UNITS.map(([value, name]) => `<option value="${value}" ${value === unit ? "selected" : ""}>${name}</option>`).join("")}</select></label></div>`;
  };
  function renderTemplateLibrary() {
    return `<div class="ae-library-toolbar"><div><h2>Your email templates <span class="ae-chip">${Object.keys(doc.templates).length}</span></h2><p class="help">Choose an email to edit its words, links and look.</p></div>${button("new-email", "+ New template")}</div><div class="ae-library">${
      Object.entries(doc.templates)
        .map(
          ([id, template]) =>
            `<article class="ae-template"><div class="ae-template-preview"><iframe data-template-preview="${escapeEmailEditorHtml(id)}" title="Preview of ${escapeEmailEditorHtml(template.subject)}" sandbox="" referrerpolicy="no-referrer" tabindex="-1" aria-hidden="true"></iframe></div><div class="ae-template-copy"><h3>${escapeEmailEditorHtml(template.subject || "Untitled email")}</h3><p>${escapeEmailEditorHtml(templateUsage(id).join(" · ") || "Not used in a sequence")}</p>${button("edit-template", "Edit template", `data-email="${escapeEmailEditorHtml(id)}"`)}</div></article>`,
        )
        .join("") ||
      '<div class="ae-empty">No templates yet. Create your first email to get started.</div>'
    }</div>`;
  }
  function renderImportedContentBlocks(t) {
    return `<h3>Message content</h3><p class="help">Open a content block to edit it. Personalization in {{ brackets }} is filled in when the email is sent. Links must start with https://, mailto: or tel:.</p>${importedDraftCopy.nodes
      .map((node, index) => {
        const words = node.textContent.trim(),
          link = node.parentElement.closest("a"),
          href = link?.getAttribute("href") || "";
        return `<details class="ae-copy-block"><summary><span class="ae-chip">${link ? "LINK / BUTTON" : node.parentElement.closest("h1,h2,h3,h4") ? "HEADING" : "TEXT"}</span> ${escapeEmailEditorHtml(words.slice(0, 65))}${words.length > 65 ? "…" : ""}</summary>${textarea("Content", `htmlcopy.${index}`, words)}${link ? (isRequiredEmailFooterLink(href) ? '<p class="help">This required opt-out link always points to the customer\'s own page.</p>' : input("Link destination", `htmllink.${index}`, href, "url")) : ""}</details>`;
      })
      .join(
        "",
      )}<details><summary>Advanced HTML and plain text</summary><p class="help">For custom layouts. Keep personalization and opt-out links intact. Scripts, event handlers and unsafe links are rejected when you save.</p>${textarea("HTML content and design", "template.html", t.html, true)}${textarea("Plain-text alternative", "template.text", t.text)}${button("refresh-blocks", "Update content blocks from this HTML", "hidden")}${button("convert", "Convert imported content to visual blocks")}</details>`;
  }
  function renderTemplateWorkbench(t) {
    return `<div class="ae-editing-label">${button("library", "← All templates", 'class="ae-text-button"')}<span class="help">${escapeEmailEditorHtml(readableId(emailId))}</span></div><div class="ae-workbench"><section class="card"><h2>Edit your email</h2><p class="help">Update the words your customers see. Your layout stays in place.</p>${input("Email subject", "template.subject", t.subject)}${t.mode === "html" ? renderImportedContentBlocks(t) : renderEmailTemplateDesignControls(t)}<details><summary>Template options</summary><label>Editing mode<select data-field="template.mode">${options(["html", "designer"], t.mode)}</select></label><p class="help">HTML keeps the imported layout. The visual designer rebuilds the layout from editable blocks; your saved and published versions remain available.</p>${button("remove-email", "Delete unused template")}</details></section><section class="ae-preview-panel"><h2>Email preview</h2><p class="help">Layout preview. Use “Preview email” for a rendered version with sample customer details. This never sends an email.</p>${preview && previewEmailId === emailId ? `<h3>${escapeEmailEditorHtml(preview.subject)}</h3>` : ""}<iframe data-current-preview title="Email draft preview" sandbox="" referrerpolicy="no-referrer"></iframe>${preview && previewEmailId === emailId ? `<details><summary>Plain text</summary><pre style="white-space:pre-wrap">${escapeEmailEditorHtml(preview.text)}</pre></details>` : ""}<div class="row">${button("preview", "Preview email")}</div></section></div>`;
  }
  function renderSequences(f) {
    return `<div class="ae-library-toolbar"><div><h2>Email sequences</h2><p class="help">Choose what starts a sequence, then arrange the emails and waits.</p></div>${button("new-flow", "+ New sequence")}</div><section class="card"><label>Choose sequence<select data-select="flow">${doc.flows.map((v) => `<option value="${escapeEmailEditorHtml(v.id)}" ${v.id === flowId ? "selected" : ""}>${escapeEmailEditorHtml(v.name)}</option>`).join("")}</select></label>${
      f
        ? `${input("Sequence name", "flow.name", f.name)}<div class="cols"><label>Starts when<select data-field="flow.trigger">${events.map((event) => `<option value="${event}" ${f.trigger === event ? "selected" : ""}>${escapeEmailEditorHtml(EMAIL_EVENT_LABELS[event] || event)}</option>`).join("")}</select></label><label class="inline"><input type="checkbox" data-field="flow.enabled" ${f.enabled ? "checked" : ""}> Include in the next published version</label></div><p class="ae-hint">Trigger → emails and waits → finish. Only eligible, consented customers can enter. Events need verified WooCommerce adapters. Signing in is not consent. Abandonment starts after the inactivity time in Sender settings; waits below are extra delays.</p><ol class="steps">${f.steps
            .map(
              (s, i) =>
                `<li class="step"><details><summary><span class="step-number">${i + 1}</span><span>${s.type === "wait" ? `Wait ${escapeEmailEditorHtml(describeEmailDuration(s.seconds))}` : escapeEmailEditorHtml(doc.templates[s.emailId]?.subject || "Choose an email")}<small>${s.type === "wait" ? "Give your customer a little time" : "Send email"}</small></span></summary>${
                  s.type === "wait"
                    ? durationInput("Wait for", `delay.${i}`, s.seconds)
                    : `<label>Email template<select data-field="step.${i}.emailId">${Object.entries(
                        doc.templates,
                      )
                        .map(
                          ([id, template]) =>
                            `<option value="${escapeEmailEditorHtml(id)}" ${id === s.emailId ? "selected" : ""}>${escapeEmailEditorHtml(template.subject)}</option>`,
                        )
                        .join(
                          "",
                        )}</select></label>${button("edit-template", "Edit this email", `data-email="${escapeEmailEditorHtml(s.emailId)}"`)}`
                }<div class="row">${button("step-up", "Move up", `data-index="${i}" ${i === 0 ? "disabled" : ""}`)}${button("step-down", "Move down", `data-index="${i}" ${i === f.steps.length - 1 ? "disabled" : ""}`)}${button("step-delete", "Remove step", `data-index="${i}"`)}</div></details></li>`,
            )
            .join(
              "",
            )}</ol><div class="row">${button("add-send", "+ Send email")}${button("add-wait", "+ Wait")}</div><details><summary>Sequence options and limits</summary><p class="help">Use a wait between emails. Sequences are linear, with waits up to 30 days in total. Publishing does not replay completed once-per-customer campaigns.</p>${button("delete-flow", "Delete this sequence")}</details>`
        : '<div class="ae-empty">No sequences yet. Add one to get started.</div>'
    }</section>`;
  }
  function renderSenderSettings() {
    return `<section class="card"><h2>Sender details</h2><p class="help">These details appear in your emails and are published with this draft. Provider credentials stay on the server. Blank values are allowed in a draft but block activation. A value saved in Agency Agents → Setup → Email wins at send time.</p><div class="cols">${[
      ["storeName", "Store name"],
      ["storeUrl", "Public store URL"],
      ["fromName", "Sender name"],
      ["fromAddress", "Sender email"],
      ["replyTo", "Reply-to email"],
      ["postalAddress", "Business postal address"],
      ["preferencesUrl", "Email preferences URL"],
    ]
      .map(([key, label]) =>
        input(
          label,
          "delivery." + key,
          doc.delivery[key],
          key.toLowerCase().includes("url")
            ? "url"
            : key === "fromAddress" || key === "replyTo"
              ? "email"
              : "text",
        ),
      )
      .join(
        "",
      )}</div><details><summary>Abandoned cart timing</summary>${durationInput("Inactivity before a cart or checkout counts as abandoned", "inactivity", doc.delivery.inactivitySeconds)}<p class="help">Sequence waits begin after this time.</p></details></section><section class="card" style="margin-top:18px"><h2>Sending limits, quiet hours and timezone</h2><p class="help">WordPress keeps the store timezone, quiet hours and the per-customer marketing cap in Agency Agents → Setup → Email. They apply to every marketing email. Emails due in quiet hours or over the cap wait until they are allowed; they are never dropped.</p><p><a href="${escapeEmailEditorHtml(senderSettingsUrl)}">Open Setup → Email</a></p></section>`;
  }
  function renderPublishAndHistory() {
    return `<section class="card"><h2>Publish a new version</h2><div class="ae-review-steps"><strong>1. Save draft</strong><span>→</span><span>2. Preview your emails</span><span>→</span><span>3. Publish, then activate</span></div><p class="warning">Publishing pauses sending and cancels old queued work. Review the preview, then explicitly activate the published version. Authentication, consent, suppression and recovery purchase-stop rules cannot be removed here.</p><div class="row">${button("publish", "Publish saved draft", `class="primary" ${dirty ? "disabled" : ""}`)}${button("discard", "Reload saved draft")}${state.supportsActivation ? button("activate", "Activate published version") + button("pause", "Pause sending") : ""}</div>${dirty ? '<p class="help">Save your edits before publishing.</p>' : ""}</section><section class="card" style="margin-top:18px"><h2>Published history</h2><p class="help">Restore copies an earlier published version into the draft. It does not publish or activate it.</p>${state.history.map((h) => `<details><summary>${escapeEmailEditorHtml(new Date(h.createdAt).toLocaleString())}</summary><code>${escapeEmailEditorHtml(h.id)}</code><p>${button("restore", "Restore to draft", `data-id="${escapeEmailEditorHtml(h.id)}"`)}</p></details>`).join("") || '<p class="help">No published versions yet. Your first published version will appear here.</p>'}</section><details><summary>Import an agent package</summary><p class="help">Merchant edits stay saved until you explicitly replace the draft. Import never changes the current published version.</p><input type="file" accept="application/json,.json" data-file="bundle" aria-label="Agent bundle JSON"><label class="inline"><input type="checkbox" data-confirm> Replace my current draft with this import</label>${button("import", "Import into draft")}</details>`;
  }
  // Keep open sections open when the same screen re-renders (typing, saving, unit changes).
  let renderedScreen = "";
  function renderEmailEditorWorkspace() {
    const openSections = [...root.querySelectorAll("details")].map((d) => d.open);
    const f = doc.flows.find((f) => f.id === flowId) || doc.flows[0];
    if (f) flowId = f.id;
    const t = doc.templates[emailId] || Object.values(doc.templates)[0];
    if (t && !doc.templates[emailId]) emailId = Object.keys(doc.templates)[0];
    if (!t) editing = false;
    importedDraftCopy =
      editing && t?.mode === "html" ? importedCopy(t.html) : null;
    const content =
      view === "sequences"
        ? renderSequences(f)
        : view === "sender"
          ? renderSenderSettings()
          : view === "publish"
            ? renderPublishAndHistory()
            : editing && t
              ? renderTemplateWorkbench(t)
              : renderTemplateLibrary();
    root.innerHTML = `<style>${css}</style><div class="ae"><div class="bar"><div><strong>Email marketing editor</strong><br><small data-draft-status>Draft version ${state.version} · ${state.publishedRevision ? "Published version available" : "No published version"} · Sending ${state.active ? "active" : "paused"}${dirty ? " · Unsaved edits" : ""}</small></div><div class="row">${button("preview", "Preview email", t ? "" : "disabled")}${button("save", "Save draft", 'class="primary"')}</div></div><div role="status" aria-live="polite" class="status ${notice.startsWith("Error:") ? "error" : "success"}">${escapeEmailEditorHtml(notice)}</div><div class="ae-tabs" role="group" aria-label="Email marketing tasks">${tab("templates", "Templates")}${tab("sequences", "Sequences")}${tab("sender", "Sender settings")}${tab("publish", "Publish & history")}</div>${content}</div>`;
    const screen = `${view}:${editing}:${emailId}:${flowId}`;
    if (screen === renderedScreen)
      root
        .querySelectorAll("details")
        .forEach((d, i) => (d.open = openSections[i] ?? d.open));
    renderedScreen = screen;
    for (const frame of root.querySelectorAll("[data-template-preview]")) {
      const template = doc.templates[frame.dataset.templatePreview];
      frame.srcdoc =
        template.mode === "html" ? template.html : visualPreview(template);
    }
    refreshCurrentTemplatePreview();
    if (busy)
      root
        .querySelectorAll("button,input,select,textarea")
        .forEach((x) => (x.disabled = true));
  }
  function refreshCurrentTemplatePreview() {
    const frame = root.querySelector("[data-current-preview]"),
      t = doc.templates[emailId];
    if (frame && t)
      frame.srcdoc =
        preview && previewEmailId === emailId
          ? preview.html
          : t.mode === "html"
            ? t.html
            : visualPreview(t);
  }
  /** Quick, inert layout sketch of a visual-designer template. The server renders the real email. */
  function visualPreview(template) {
    const design = template.design || DEFAULT_EMAIL_EDITOR_DESIGN;
    const blocks = (template.blocks || [])
      .map((block) =>
        block.type === "divider"
          ? "<hr>"
          : block.type === "image"
            ? `<p>[Image: ${escapeEmailEditorHtml(block.alt || "Email image")}]</p>`
            : `<${block.type === "heading" ? "h2" : "p"}>${escapeEmailEditorHtml(block.text || "").replaceAll("\n", "<br>")}</${block.type === "heading" ? "h2" : "p"}>`,
      )
      .join("");
    // Escape the complete style attribute: merchant content must never create attributes or markup.
    return `<html><body style="${escapeEmailEditorHtml(`background:${design.background};color:${design.text};font-family:${design.font};padding:24px;text-align:${design.align}`)}"><div style="${escapeEmailEditorHtml(`background:${design.surface};padding:24px;max-width:${design.width}px;border-radius:${design.radius}px;margin:auto`)}">${blocks}</div></body></html>`;
  }
  function renderEmailTemplateDesignControls(t) {
    const d = t.design;
    return `<details><summary>Colors, layout and branding</summary><div class="cols">${["background", "surface", "text", "accent"].map((k) => input(k[0].toUpperCase() + k.slice(1) + " color", "design." + k, d[k], "color")).join("")}${input("Email width (320–800px)", "design.width", d.width, "number")}${input("Corner radius (0–32px)", "design.radius", d.radius, "number")}</div><label>Email-safe font<select data-field="design.font">${options(["Arial, Helvetica, sans-serif", "Georgia, serif", "Verdana, Geneva, sans-serif"], d.font)}</select></label><label>Alignment<select data-field="design.align">${options(["left", "center"], d.align)}</select></label>${input("Logo URL (HTTPS, optional)", "design.logoUrl", d.logoUrl)}${input("Logo alternative text", "design.logoAlt", d.logoAlt)}</details><h3>Content blocks</h3>${t.blocks.map((b, i) => `<div class="block"><div class="row"><strong>${escapeEmailEditorHtml(b.type)}</strong>${button("block-up", "↑", `data-index="${i}" aria-label="Move block ${i + 1} up"`)}${button("block-down", "↓", `data-index="${i}" aria-label="Move block ${i + 1} down"`)}${button("block-delete", "Remove", `data-index="${i}"`)}</div>${["heading", "paragraph", "button"].includes(b.type) ? textarea("Text", `block.${i}.text`, b.text || "") : ""}${["button", "image"].includes(b.type) ? input(b.type === "image" ? "Image URL" : "Button URL", `block.${i}.url`, b.url || "") : ""}${b.type === "image" ? input("Alternative text", `block.${i}.alt`, b.alt || "") : ""}</div>`).join("")}<div class="row">${["heading", "paragraph", "button", "image", "divider"].map((k) => button("new-block", `Add ${k}`, `data-kind="${k}"`)).join("")}</div><p class="help">Personalization uses declared variables such as {{ customer.first_name | default: "there" }}. Required sender, address and opt-out footer is added automatically.</p>`;
  }
  function markEmailEditorDraftUnsaved() {
    dirty = true;
    const publish = root.querySelector("[data-action=publish]");
    if (publish) publish.disabled = true;
    const status = root.querySelector("[data-draft-status]");
    if (status && !status.textContent.includes("Unsaved edits"))
      status.textContent += " · Unsaved edits";
  }
  /** Read an amount + unit pair from the form and return whole seconds. */
  function readEmailDurationSeconds(key) {
    const amount = root.querySelector(`[data-field="${key}.amount"]`),
      unit = root.querySelector(`[data-field="${key}.unit"]`);
    return Math.round(Number(amount?.value || 0) * Number(unit?.value || 1));
  }
  function updateEmailEditorFieldValue(path, value) {
    const f = doc.flows.find((f) => f.id === flowId),
      t = doc.templates[emailId],
      parts = path.split(".");
    if (parts[0] === "htmlcopy" || parts[0] === "htmllink") {
      // Edit the parsed copy in place so block indexes stay valid while typing, then store the serialized HTML.
      // The server re-validates the whole HTML (no scripts, event handlers or unsafe URLs) on save and publish.
      importedDraftCopy ||= importedCopy(t.html);
      const { parsed, nodes } = importedDraftCopy,
        node = nodes[Number(parts[1])];
      if (node && parts[0] === "htmlcopy") {
        const previous = node.textContent.trim();
        node.textContent =
          (node.textContent.match(/^\s*/)?.[0] || "") +
          value +
          (node.textContent.match(/\s*$/)?.[0] || "");
        t.html = serializeImportedCopy(parsed);
        if (previous && t.text.includes(previous))
          t.text = t.text.replace(previous, () => value);
      }
      const link = node?.parentElement.closest("a");
      if (link && parts[0] === "htmllink") {
        const previous = link.getAttribute("href");
        if (isRequiredEmailFooterLink(previous)) return;
        link.setAttribute("href", value.trim());
        t.html = serializeImportedCopy(parsed);
        if (previous && t.text.includes(previous))
          t.text = t.text.replace(previous, () => value.trim());
      }
    }
    if (parts[0] === "delay")
      f.steps[Number(parts[1])].seconds = readEmailDurationSeconds(
        `delay.${parts[1]}`,
      );
    if (parts[0] === "inactivity")
      doc.delivery.inactivitySeconds = readEmailDurationSeconds("inactivity");
    if (parts[0] === "delivery") doc.delivery[parts[1]] = value;
    if (parts[0] === "template") {
      t[parts[1]] = value;
      if (parts[1] === "html") {
        // Block indexes no longer match the HTML: lock the block fields until the list is rebuilt.
        importedDraftCopy = null;
        root
          .querySelectorAll('[data-field^="htmlcopy."],[data-field^="htmllink."]')
          .forEach((x) => (x.disabled = true));
        const refresh = root.querySelector("[data-action=refresh-blocks]");
        if (refresh) refresh.hidden = false;
      }
    }
    if (parts[0] === "design")
      t.design[parts[1]] = ["width", "radius"].includes(parts[1])
        ? Number(value)
        : value;
    if (parts[0] === "block") t.blocks[Number(parts[1])][parts[2]] = value;
    if (parts[0] === "step") f.steps[Number(parts[1])][parts[2]] = value;
    if (parts[0] === "flow") f[parts[1]] = value;
    if (parts[0] !== "delivery" && parts[0] !== "inactivity") {
      preview = null;
      refreshCurrentTemplatePreview();
    }
    markEmailEditorDraftUnsaved();
    if (path === "template.mode") renderEmailEditorWorkspace();
  }
  function createEditableEmailTemplate() {
    const key = createEmailEditorRecordId("em");
    doc.templates[key] = {
      mode: "designer",
      subject: "Your email subject",
      html: "",
      text: "",
      design: { ...DEFAULT_EMAIL_EDITOR_DESIGN },
      blocks: [
        {
          id: createEmailEditorRecordId("block"),
          type: "heading",
          text: "Your heading",
        },
        {
          id: createEmailEditorRecordId("block"),
          type: "paragraph",
          text: 'Hi {{ customer.first_name | default: "there" }},\nWrite your message here.',
        },
        {
          id: createEmailEditorRecordId("block"),
          type: "button",
          text: "Visit our store",
          url: "{{ store.url | url }}",
        },
      ],
    };
    emailId = key;
    return key;
  }
  async function submitEmailEditorActionToServer(intent, extra = {}) {
    busy = true;
    notice = "Working…";
    renderEmailEditorWorkspace();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({ intent, version: state.version, ...extra }),
      });
      const r = await response.json();
      if (!response.ok || r.error) throw Error(r.error || "Request failed");
      if (intent === "preview") {
        preview = r.preview;
        previewEmailId = emailId;
        view = "templates";
        editing = true;
      } else {
        state = r;
        if (!["activate", "pause"].includes(intent)) {
          doc = cloneEmailEditorDocument(r.document);
          // Saved, reloaded, imported, restored or published: the browser copy now matches storage.
          dirty = false;
          preview = null;
        }
      }
      notice =
        intent === "publish"
          ? "Published. Sending is paused; review and activate separately."
          : intent === "restore"
            ? "Version restored to draft. Preview before publishing."
            : intent === "activate"
              ? "Published version activated."
              : intent === "pause"
                ? "Sending paused."
                : intent === "reload"
                  ? "Saved draft reloaded from storage."
                  : intent === "import"
                    ? "Agent package imported into the draft."
                    : intent === "preview"
                      ? "Preview generated with synthetic data."
                      : "Draft saved and reloaded from storage.";
    } catch (e) {
      notice = "Error: " + e.message;
    } finally {
      busy = false;
      renderEmailEditorWorkspace();
    }
  }
  function applyEmailEditorDraftChange(action, el) {
    const f = doc.flows.find((f) => f.id === flowId),
      t = doc.templates[emailId],
      i = Number(el.dataset.index);
    let a;
    if (action === "new-email") {
      createEditableEmailTemplate();
      view = "templates";
      editing = true;
    } else if (action === "remove-email") {
      if (doc.flows.some((f) => f.steps.some((s) => s.emailId === emailId)))
        throw Error("Remove this template from sequences first");
      delete doc.templates[emailId];
      emailId = "";
      editing = false;
    } else if (action === "new-flow") {
      const key = createEmailEditorRecordId("wf"),
        email = createEditableEmailTemplate();
      doc.base.workflows.push({
        schema: "urn:emailkit:workflow",
        schema_version: "1-0-0",
        workflow_id: key,
        status: "validated",
        legal_class: "commercial",
        variables: [],
        steps: [],
        trigger: { event: "customer.subscribed" },
      });
      doc.flows.push({
        id: key,
        name: "New sequence",
        enabled: true,
        trigger: "customer.subscribed",
        steps: [
          {
            id: createEmailEditorRecordId("send"),
            type: "send_email",
            emailId: email,
          },
        ],
      });
      flowId = key;
      view = "sequences";
    } else if (action === "delete-flow") {
      doc.flows = doc.flows.filter((v) => v.id !== flowId);
      doc.base.workflows = doc.base.workflows.filter(
        (v) => v.workflow_id !== flowId,
      );
      flowId = "";
    } else if (action === "add-wait")
      f.steps.push({
        id: createEmailEditorRecordId("wait"),
        type: "wait",
        seconds: 86400,
      });
    else if (action === "add-send") {
      if (f.steps.at(-1)?.type === "send_email")
        f.steps.push({
          id: createEmailEditorRecordId("wait"),
          type: "wait",
          seconds: 86400,
        });
      f.steps.push({
        id: createEmailEditorRecordId("send"),
        type: "send_email",
        emailId: emailId || Object.keys(doc.templates)[0] || "",
      });
    } else if (action.startsWith("step-") || action.startsWith("block-")) {
      a = action.startsWith("step-") ? f.steps : t.blocks;
      if (action.endsWith("delete")) a.splice(i, 1);
      else {
        const j = action.endsWith("up") ? i - 1 : i + 1;
        if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]];
      }
    } else if (action === "new-block")
      t.blocks.push({
        id: createEmailEditorRecordId("block"),
        type: el.dataset.kind,
        text: "",
        url: "",
        alt: "",
      });
    else if (action === "convert") {
      const page = new DOMParser().parseFromString(t.html, "text/html"),
        blocks = [];
      for (const node of page.querySelectorAll("h1,h2,h3,p,a,img")) {
        if (node.parentElement?.closest("p,a,h1,h2,h3")) continue;
        const href = node.getAttribute("href") || "";
        if (isRequiredEmailFooterLink(href)) continue;
        const words = node.textContent.trim();
        if (
          words.includes("store.postal_address") ||
          isRequiredEmailFooterLink(words) ||
          words === "{{ store.name }}"
        )
          continue;
        if (node.tagName === "IMG")
          blocks.push({
            id: createEmailEditorRecordId("block"),
            type: "image",
            url: node.getAttribute("src") || "",
            alt: node.getAttribute("alt") || "",
          });
        else if (node.tagName === "A")
          blocks.push({
            id: createEmailEditorRecordId("block"),
            type: "button",
            text: words,
            url: node.getAttribute("href") || "",
          });
        else if (words)
          blocks.push({
            id: createEmailEditorRecordId("block"),
            type: node.tagName.startsWith("H") ? "heading" : "paragraph",
            text: words,
          });
      }
      t.blocks = blocks.length
        ? blocks
        : [
            {
              id: createEmailEditorRecordId("block"),
              type: "paragraph",
              text: "Write your message here.",
            },
          ];
      t.mode = "designer";
    }
    preview = null;
    markEmailEditorDraftUnsaved();
    renderEmailEditorWorkspace();
  }
  async function handleEmailEditorClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el || busy) return;
    const action = el.dataset.action;
    try {
      if (action === "view") {
        // Choosing Templates again returns from the workbench to the library.
        if (view === "templates" && el.dataset.view === "templates")
          editing = false;
        view = el.dataset.view;
        renderEmailEditorWorkspace();
      } else if (action === "refresh-blocks") {
        renderEmailEditorWorkspace();
      } else if (action === "library") {
        editing = false;
        renderEmailEditorWorkspace();
      } else if (action === "edit-template") {
        if (!doc.templates[el.dataset.email]) return;
        emailId = el.dataset.email;
        view = "templates";
        editing = true;
        renderEmailEditorWorkspace();
      } else if (action === "save")
        await submitEmailEditorActionToServer("save-draft", { document: doc });
      else if (action === "preview")
        await submitEmailEditorActionToServer("preview", {
          document: doc,
          emailId,
        });
      else if (action === "publish")
        await submitEmailEditorActionToServer("publish");
      else if (action === "activate" || action === "pause")
        await submitEmailEditorActionToServer(action);
      else if (action === "restore")
        await submitEmailEditorActionToServer("restore", { id: el.dataset.id });
      else if (action === "discard") {
        if (
          dirty &&
          !window.confirm("Discard your unsaved edits and reload the saved draft?")
        )
          return;
        await submitEmailEditorActionToServer("reload");
      } else if (action === "import") {
        const file = root.querySelector("[data-file]").files[0];
        if (!file || file.size > 5000000)
          throw Error("Choose an agent bundle under 5 MB");
        await submitEmailEditorActionToServer("import", {
          bundle: JSON.parse(await file.text()),
          replace: root.querySelector("[data-confirm]").checked,
        });
      } else applyEmailEditorDraftChange(action, el);
    } catch (error) {
      notice = "Error: " + error.message;
      renderEmailEditorWorkspace();
    }
  }
  function handleEmailEditorFieldChange(e) {
    const el = e.target;
    if (el.dataset.select) {
      if (el.dataset.select === "flow") flowId = el.value;
      else emailId = el.value;
      renderEmailEditorWorkspace();
    } else if (el.dataset.field) {
      updateEmailEditorFieldValue(
        el.dataset.field,
        el.type === "checkbox" ? el.checked : el.value,
      );
      // Refresh the step label after a unit change. Selects only: re-rendering on a text field blur would swallow the next click.
      if (el.tagName === "SELECT" && el.dataset.field.startsWith("delay."))
        renderEmailEditorWorkspace();
    }
  }
  function handleEmailEditorTextInput(e) {
    if (
      e.target.dataset.field &&
      !["checkbox", "select-one", "color"].includes(e.target.type)
    )
      updateEmailEditorFieldValue(e.target.dataset.field, e.target.value);
  }
  /** Warn before leaving the page (reload, close, admin menu link) with unsaved edits. */
  const warnBeforeUnloadWithUnsavedEdits = (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  const confirmNavigationWithUnsavedEdits = (event) => {
    const link = event.target.closest?.("a[href]");
    if (
      dirty &&
      link &&
      !link.getAttribute("href").startsWith("#") &&
      link.target !== "_blank" &&
      !window.confirm("You have unsaved email edits. Leave without saving?")
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  window.addEventListener("beforeunload", warnBeforeUnloadWithUnsavedEdits);
  document.addEventListener("click", confirmNavigationWithUnsavedEdits, true);
  root.addEventListener("click", handleEmailEditorClick);
  root.addEventListener("change", handleEmailEditorFieldChange);
  root.addEventListener("input", handleEmailEditorTextInput);
  renderEmailEditorWorkspace();
  return {
    destroy() {
      window.removeEventListener(
        "beforeunload",
        warnBeforeUnloadWithUnsavedEdits,
      );
      document.removeEventListener(
        "click",
        confirmNavigationWithUnsavedEdits,
        true,
      );
      root.removeEventListener("click", handleEmailEditorClick);
      root.removeEventListener("change", handleEmailEditorFieldChange);
      root.removeEventListener("input", handleEmailEditorTextInput);
      root.innerHTML = "";
    },
  };
}
