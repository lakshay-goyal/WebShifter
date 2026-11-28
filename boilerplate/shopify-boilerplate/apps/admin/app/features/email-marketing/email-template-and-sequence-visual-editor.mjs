/** Render and edit email content, design, sender settings and sequences in the client browser. */
/** Shared merchant editor. The server owns validation, persistence and publication. */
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
  accent: "#075c3f",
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
];
const css = `
.ae{font:14px/1.55 'DM Sans',Inter,system-ui,sans-serif;color:#20221c}.ae *{box-sizing:border-box}.ae [hidden]{display:none!important}.ae .bar,.ae .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ae .bar{justify-content:space-between;padding:16px 18px;background:#fff;border:1px solid #e2e7e0;border-radius:10px}.ae .bar strong{font-size:13px}.ae .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;margin-top:18px}.ae .card{padding:22px;border:1px solid #e2e7e0;border-radius:11px;background:#fff;min-width:0}.ae h2{font-size:16px;letter-spacing:-.4px;margin:0 0 14px}.ae h3{font-size:14px;margin:12px 0}.ae label{display:block;margin:14px 0;font-size:12px;color:#415045}.ae input:not([type=checkbox]),.ae select,.ae textarea{font:13px/1.5 inherit;font-family:inherit;display:block;width:100%;max-width:100%;min-width:0;padding:10px 11px;border:1px solid #cdd8cc;border-radius:7px;background:white;color:#20221c}.ae input[type=color]{height:40px;padding:4px}.ae textarea{min-height:85px}.ae textarea.code{font:11px/1.5 monospace;min-height:230px}.ae button{font:600 12px/1.4 'DM Sans',Inter,system-ui,sans-serif;min-height:38px;padding:9px 13px;background:#fff;border:1px solid #ccd6cb;border-radius:7px;color:#32463a;cursor:pointer}.ae button.primary{background:#075c3f;color:white;border-color:#075c3f}.ae button:hover{background:#edf5ef}.ae button.primary:hover{background:#064c34}.ae button:disabled{opacity:.5;cursor:default}.ae :focus-visible{outline:3px solid #50976d;outline-offset:2px}.ae small,.ae .help{color:#647166;font-size:11px}.ae .steps{padding:0;list-style:none;counter-reset:step}.ae .step{position:relative;padding:15px;margin:0 0 26px;border:1px solid #dce5d9;background:#fff;border-radius:9px}.ae .step:not(:last-child):after{content:'↓';position:absolute;bottom:-25px;left:23px;height:24px;color:#438566}.ae .step summary{list-style:none;display:flex;align-items:center;gap:12px;cursor:pointer;font-size:12px;font-weight:600}.ae .step-number{display:grid;place-items:center;width:30px;height:30px;flex-shrink:0;border-radius:8px;background:#edf5ef;color:#075c3f;font-size:11px}.ae .step summary small{display:block;font-weight:400}.ae .block{padding:14px;margin:10px 0;border:1px solid #e2e7e0;background:#f8faf6;border-radius:8px}.ae .status:empty{display:none}.ae .status{margin-top:12px;padding:10px;border-radius:7px;font-size:12px}.ae .error{color:#9f2d21;background:#fff1ed}.ae .success{color:#075c3f;background:#edf5ef}.ae .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ae iframe{width:100%;height:600px;border:0;background:white;border-radius:7px}.ae .full{grid-column:1/-1}.ae code{word-break:break-all}.ae .warning{font-size:11px;color:#647166;padding:10px 0;margin:4px 0}.ae .inline{display:inline-flex;gap:8px;align-items:center}.ae .inline input{display:inline;width:auto}.ae .ae-tabs{display:flex;gap:24px;border-bottom:1px solid #e2e7e0;margin:20px 0}.ae .ae-tabs button{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;padding:11px 0;color:#647166}.ae .ae-tabs button[aria-pressed=true]{border-bottom-color:#075c3f;color:#075c3f}.ae .ae-library{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.ae .ae-template{padding:0;overflow:hidden;border:1px solid #e2e7e0;border-radius:11px;background:#fff}.ae .ae-template-preview{height:190px;overflow:hidden;background:#e9efea;padding:14px 14px 0;position:relative;pointer-events:none}.ae .ae-template-preview iframe{height:620px;width:200%;max-width:none;transform:scale(.5);transform-origin:top left;border-radius:4px;pointer-events:none}.ae .ae-template-copy{padding:17px}.ae .ae-template h3{font-size:13px;margin:0 0 7px;overflow-wrap:anywhere}.ae .ae-template-copy p{font-size:10px;color:#647166;margin:0 0 15px}.ae .ae-template button{width:100%;font-size:11px}.ae .ae-library-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:24px 0 18px}.ae .ae-library-toolbar h2{margin:0}.ae .ae-library-toolbar p{margin:5px 0 0}.ae .ae-preview-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:15px}.ae .ae-preview-heading h2{margin:0}.ae .ae-device{background:#edf5ef;font-size:9px;padding:4px 9px;border-radius:5px;color:#075c3f}.ae .ae-usage{font-size:10px;color:#647166}.ae .ae-preview-panel{background:#eaf0e9;padding:18px;border:1px solid #dfe7db;border-radius:11px;min-width:0}.ae details{border:1px solid #e2e7e0;padding:13px;border-radius:8px;margin:12px 0}.ae summary{cursor:pointer;font-size:12px;font-weight:600}.ae .ae-empty{padding:45px;text-align:center;background:#fff;border:1px dashed #cdd8cc;border-radius:10px}.ae .ae-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:20px;margin-top:17px;align-items:start}.ae .ae-editing-label{display:flex;align-items:center;gap:9px;margin-bottom:18px}.ae .ae-editing-label span{font-size:11px;color:#647166}.ae .ae-review-steps{display:flex;gap:14px;color:#647166;font-size:11px;margin:18px 0}.ae .ae-review-steps strong{color:#075c3f}.ae .ae-text-button{border:0;padding:5px;background:none;color:#075c3f}.ae .ae-hint{background:#edf5ef;border-radius:8px;padding:13px;color:#3f6550;font-size:11px;margin:14px 0}.ae .ae-chip{display:inline-block;padding:3px 7px;background:#edf5ef;color:#075c3f;font-size:9px;border-radius:4px}
@media(max-width:1150px){.ae .ae-library{grid-template-columns:repeat(2,minmax(0,1fr))}.ae .ae-workbench{grid-template-columns:1fr}}@media(max-width:800px){.ae .grid{grid-template-columns:minmax(0,1fr)}.ae .cols{grid-template-columns:1fr}.ae .bar{align-items:flex-start}.ae .ae-tabs{gap:18px;overflow:auto}.ae .ae-tabs button{white-space:nowrap}.ae .ae-library{gap:12px}}@media(max-width:480px){.ae .ae-library{grid-template-columns:1fr}.ae .card{padding:16px}.ae .ae-library-toolbar{align-items:flex-start}.ae .bar{padding:14px}.ae .bar .row{gap:7px}.ae button{font-size:11px;padding:8px 10px}.ae .ae-review-steps{flex-wrap:wrap}.ae .ae-template-preview{height:220px}}`;
export function mountEmailTemplateAndSequenceEditor(root, initial, endpoint) {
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
  const eventLabels = {
    "customer.login": "Customer signs in",
    "customer.created": "Customer account created",
    "customer.subscribed": "Customer subscribes",
    "cart.abandoned": "Cart left behind",
    "checkout.abandoned": "Checkout left behind",
    "order.placed": "Order placed",
  };
  const readableId = (id) => id.replace(/^em_/, "").replaceAll("_", " ");
  function importedCopy(html) {
    const parsed = new DOMParser().parseFromString(html || "", "text/html");
    const walker = parsed.createTreeWalker(parsed.body, 4);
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
  const templateUsage = (id) =>
    doc.flows
      .filter((f) => f.steps.some((s) => s.emailId === id))
      .map((f) => f.name);
  const tab = (id, label) =>
    button("view", label, `data-view="${id}" aria-pressed="${view === id}"`);
  const waitLabel = (seconds) =>
    seconds % 86400 === 0
      ? `${seconds / 86400} day${seconds === 86400 ? "" : "s"}`
      : seconds % 3600 === 0
        ? `${seconds / 3600} hours`
        : `${seconds} seconds`;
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
  function renderEmailEditorWorkspace() {
    const f = doc.flows.find((f) => f.id === flowId) || doc.flows[0];
    if (f) flowId = f.id;
    const t = doc.templates[emailId] || Object.values(doc.templates)[0];
    if (t && !doc.templates[emailId]) emailId = Object.keys(doc.templates)[0];
    const tabs = `<div class="ae-tabs" aria-label="Email marketing tasks">${tab("templates", "Templates")}${tab("sequences", "Sequences")}${tab("sender", "Sender settings")}${tab("publish", "Publish & history")}</div>`;
    importedDraftCopy = t?.mode === "html" ? importedCopy(t.html) : null;
    let content = "";
    if (view === "templates" && !editing)
      content = `<div class="ae-library-toolbar"><div><h2>Your email templates <span class="ae-chip">${Object.keys(doc.templates).length}</span></h2><p class="help">Choose an email to edit its copy or see how it looks.</p></div>${button("new-email", "+ New template")}</div><div class="ae-library">${
        Object.entries(doc.templates)
          .map(
            ([id, template]) =>
              `<article class="ae-template"><div class="ae-template-preview"><iframe data-template-preview="${escapeEmailEditorHtml(id)}" title="Preview of ${escapeEmailEditorHtml(template.subject)}" sandbox="" referrerpolicy="no-referrer" tabindex="-1" aria-hidden="true"></iframe></div><div class="ae-template-copy"><h3>${escapeEmailEditorHtml(template.subject || "Untitled email")}</h3><p>${escapeEmailEditorHtml(templateUsage(id).join(" · ") || "Not used in a sequence")}</p>${button("edit-template", "Edit template ↗", `data-email="${escapeEmailEditorHtml(id)}"`)}</div></article>`,
          )
          .join("") ||
        '<div class="ae-empty">No templates yet. Create your first email to get started.</div>'
      }</div>`;
    if (view === "templates" && editing && t)
      content = `<div class="ae-editing-label">${button("library", "← All templates", 'class="ae-text-button"')}<span>${escapeEmailEditorHtml(readableId(emailId))}</span></div><div class="ae-workbench"><section class="card"><h2>Edit your email</h2><p class="help">Update the words your customers see. Your layout stays in place.</p>${input("Email subject", "template.subject", t.subject)}${t.mode === "html" ? `<h3>Message content</h3><p class="help">Open a content block to edit it. Personalization in {{ brackets }} is filled when sending.</p>${importedDraftCopy.nodes.map((node, index) => `<details class="ae-copy-block"><summary><span class="ae-chip">${node.parentElement.closest("a") ? "LINK / BUTTON" : node.parentElement.closest("h1,h2,h3") ? "HEADING" : "TEXT"}</span> ${escapeEmailEditorHtml(node.textContent.trim().slice(0, 65))}${node.textContent.trim().length > 65 ? "…" : ""}</summary>${textarea("Content", `htmlcopy.${index}`, node.textContent.trim())}${node.parentElement.closest("a") ? input("Link destination", `htmllink.${index}`, node.parentElement.closest("a").getAttribute("href") || "") : ""}</details>`).join("")}<details><summary>Advanced HTML and plain text</summary><p class="help">For custom layouts. Keep personalization and opt-out links intact.</p>${textarea("HTML content and design", "template.html", t.html, true)}${textarea("Plain-text alternative", "template.text", t.text)}${button("convert", "Convert imported content to visual blocks")}</details>` : renderEmailTemplateDesignControls(t)}<details><summary>Template options</summary><label>Editing mode<select data-field="template.mode">${options(["html", "designer"], t.mode)}</select></label><p class="help">Visual blocks rebuild the imported layout. Review before saving.</p>${button("remove-email", "Delete unused template")}</details></section><section class="ae-preview-panel"><div class="ae-preview-heading"><h2>Email preview</h2><span class="ae-device">CUSTOMER VIEW</span></div><p class="help">Layout preview. Use “Preview email” for a rendered version with sample customer details.</p><iframe data-current-preview title="Email draft preview" sandbox="" referrerpolicy="no-referrer"></iframe><div class="row">${button("preview", "Preview email")}</div></section></div>`;
    if (view === "sequences")
      content = `<div class="ae-library-toolbar"><div><h2>Email sequences</h2><p class="help">Choose what starts a sequence, then arrange the emails and waits.</p></div>${button("new-flow", "+ New sequence")}</div><section class="card"><label>Choose sequence<select data-select="flow">${doc.flows.map((v) => `<option value="${escapeEmailEditorHtml(v.id)}" ${v.id === flowId ? "selected" : ""}>${escapeEmailEditorHtml(v.name)}</option>`).join("")}</select></label>${
        f
          ? `${input("Sequence name", "flow.name", f.name)}<div class="cols"><label>Starts when<select data-field="flow.trigger">${events.map((event) => `<option value="${event}" ${f.trigger === event ? "selected" : ""}>${eventLabels[event]}</option>`).join("")}</select></label><label class="inline"><input type="checkbox" data-field="flow.enabled" ${f.enabled ? "checked" : ""}> Include in the next published version</label></div><p class="ae-hint">Trigger → emails and waits → finish. Only eligible, consented customers can enter. Event connections must be configured separately.</p><ol class="steps">${f.steps
              .map(
                (step, i) =>
                  `<li class="step"><details><summary><span class="step-number">${i + 1}</span><span>${step.type === "wait" ? `Wait ${waitLabel(step.seconds)}` : escapeEmailEditorHtml(doc.templates[step.emailId]?.subject || "Choose an email")}<small>${step.type === "wait" ? "Give your customer a little time" : "Send email"}</small></span></summary>${
                    step.type === "wait"
                      ? `<div class="cols">${input("Wait for", `delay.${i}.amount`, step.seconds % 86400 === 0 ? step.seconds / 86400 : step.seconds % 3600 === 0 ? step.seconds / 3600 : step.seconds, "number")}<label>Time unit<select data-field="delay.${i}.unit">${[
                          [1, "Seconds"],
                          [60, "Minutes"],
                          [3600, "Hours"],
                          [86400, "Days"],
                        ]
                          .map(
                            ([value, label]) =>
                              `<option value="${value}" ${value === (step.seconds % 86400 === 0 ? 86400 : step.seconds % 3600 === 0 ? 3600 : 1) ? "selected" : ""}>${label}</option>`,
                          )
                          .join("")}</select></label></div>`
                      : `<label>Email template<select data-field="step.${i}.emailId">${Object.entries(
                          doc.templates,
                        )
                          .map(
                            ([id, template]) =>
                              `<option value="${escapeEmailEditorHtml(id)}" ${id === step.emailId ? "selected" : ""}>${escapeEmailEditorHtml(template.subject)}</option>`,
                          )
                          .join(
                            "",
                          )}</select></label>${button("edit-template", "Edit this email", `data-email="${escapeEmailEditorHtml(step.emailId)}"`)}`
                  }<div class="row">${button("step-up", "Move up", `data-index="${i}" ${i === 0 ? "disabled" : ""}`)}${button("step-down", "Move down", `data-index="${i}" ${i === f.steps.length - 1 ? "disabled" : ""}`)}${button("step-delete", "Remove step", `data-index="${i}"`)}</div></details></li>`,
              )
              .join(
                "",
              )}</ol><div class="row">${button("add-send", "+ Send email")}${button("add-wait", "+ Wait")}</div><details><summary>Sequence options and limits</summary><p class="help">Use a wait between emails. Up to 30 steps and 30 days total. Publishing does not replay completed campaigns.</p>${button("delete-flow", "Delete this sequence")}</details>`
          : '<div class="ae-empty">No sequences yet. Add one to get started.</div>'
      }</section>`;
    if (view === "sender")
      content = `<section class="card"><h2>Make it personal. Make it recognizable.</h2><p class="help">These details appear in your emails. Your agency manages provider credentials separately.</p><div class="cols">${[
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
        )}</div><details><summary>Abandoned cart timing</summary>${input("Inactivity before a cart is considered abandoned (seconds)", "delivery.inactivitySeconds", doc.delivery.inactivitySeconds, "number")}<p class="help">Sequence waits begin after this threshold.</p></details><details><summary>Sending limits and quiet hours</summary>${input("Store timezone (IANA, for example Europe/London)", "delivery.timezone", doc.delivery.timezone || "UTC", "text")}${input("Maximum marketing emails per customer (0 = no cap)", "delivery.globalCapCount", doc.delivery.globalCapCount ?? 0, "number")}${input("Cap period (days)", "delivery.globalCapDays", doc.delivery.globalCapDays ?? 7, "number")}${input("Quiet hours start (HH:MM, empty for none)", "delivery.quietHoursStart", doc.delivery.quietHoursStart || "", "text")}${input("Quiet hours end (HH:MM)", "delivery.quietHoursEnd", doc.delivery.quietHoursEnd || "", "text")}<p class="help">Marketing emails due during quiet hours or over the cap wait until they are allowed; they are never dropped. The cap applies to sequences that opt in.</p></details></section>`;
    if (view === "publish")
      content = `<section class="card"><h2>Ready for the next version?</h2><div class="ae-review-steps"><strong>01 Save draft</strong><span>→</span><span>02 Preview your emails</span><span>→</span><span>03 Publish and review</span></div><p class="help">Publishing pauses sending; queued steps keep their original version and resume when you activate again. Activate the reviewed published version separately in sending settings.</p><div class="row">${button("publish", "Publish saved draft", `class="primary" ${dirty ? "disabled" : ""}`)}${button("discard", "Reload saved draft")}${state.supportsActivation ? button("activate", "Activate published version") + button("pause", "Pause sending") : '<a href="/app/email-automation">Open sending settings →</a>'}</div></section><section class="card" style="margin-top:18px"><h2>Published history</h2><p class="help">Restoring a version copies it into the draft. It does not change live sending.</p>${state.history.map((h) => `<details><summary>${escapeEmailEditorHtml(new Date(h.createdAt).toLocaleString())}</summary><code>${escapeEmailEditorHtml(h.id)}</code><p>${button("restore", "Restore to draft", `data-id="${escapeEmailEditorHtml(h.id)}"`)}</p></details>`).join("") || '<p class="help">No published versions yet. Your first published version will appear here.</p>'}</section><details><summary>Import an agent package</summary><p class="help">Import replaces the saved draft only with your explicit approval. It never changes the published version.</p><input type="file" accept="application/json,.json" data-file="bundle" aria-label="Agent bundle JSON"><label class="inline"><input type="checkbox" data-confirm> Replace my current draft with this import</label>${button("import", "Import into draft")}</details>`;
    root.innerHTML = `<style>${css}</style><div class="ae"><div class="bar"><div><strong>Your email workspace</strong><br><small data-draft-status>Draft ${state.version} · ${state.publishedRevision ? "Published version available" : "Not published yet"} · Sending ${state.active ? "active" : "paused"}${dirty ? " · Unsaved edits" : ""}</small></div><div class="row">${button("preview", "Preview email")}${button("save", "Save draft", 'class="primary"')}</div></div><div role="status" aria-live="polite" class="status ${notice.startsWith("Error:") ? "error" : "success"}">${escapeEmailEditorHtml(notice)}</div>${tabs}${content}</div>`;
    for (const frame of root.querySelectorAll("[data-template-preview]")) {
      const template = doc.templates[frame.dataset.templatePreview];
      frame.srcdoc =
        template.mode === "html" ? template.html : visualPreview(template);
    }
    const frame = root.querySelector("[data-current-preview]");
    if (frame && t)
      frame.srcdoc =
        preview && previewEmailId === emailId
          ? preview.html
          : t.mode === "html"
            ? t.html
            : visualPreview(t);
    if (busy)
      root
        .querySelectorAll("button,input,select,textarea")
        .forEach((x) => (x.disabled = true));
  }
  function visualPreview(template) {
    const design = template.design;
    const blocks = template.blocks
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
    return `<details><summary>Colors, layout and branding</summary><h3>Design settings</h3><div class="cols">${["background", "surface", "text", "accent"].map((k) => input(k[0].toUpperCase() + k.slice(1) + " color", "design." + k, d[k], "color")).join("")}${input("Email width (320–800px)", "design.width", d.width, "number")}${input("Corner radius (0–32px)", "design.radius", d.radius, "number")}</div><label>Email-safe font<select data-field="design.font">${options(["Arial, Helvetica, sans-serif", "Georgia, serif", "Verdana, Geneva, sans-serif"], d.font)}</select></label><label>Alignment<select data-field="design.align">${options(["left", "center"], d.align)}</select></label>${input("Logo URL (HTTPS, optional)", "design.logoUrl", d.logoUrl)}${input("Logo alternative text", "design.logoAlt", d.logoAlt)}</details><h3>Content blocks</h3>${t.blocks.map((b, i) => `<div class="block"><div class="row"><strong>${escapeEmailEditorHtml(b.type)}</strong>${button("block-up", "↑", `data-index="${i}" aria-label="Move block ${i + 1} up"`)}${button("block-down", "↓", `data-index="${i}" aria-label="Move block ${i + 1} down"`)}${button("block-delete", "Remove", `data-index="${i}"`)}</div>${["heading", "paragraph", "button"].includes(b.type) ? textarea("Text", `block.${i}.text`, b.text || "") : ""}${["button", "image"].includes(b.type) ? input(b.type === "image" ? "Image URL" : "Button URL", `block.${i}.url`, b.url || "") : ""}${b.type === "image" ? input("Alternative text", `block.${i}.alt`, b.alt || "") : ""}</div>`).join("")}<div class="row">${["heading", "paragraph", "button", "image", "divider"].map((k) => button("new-block", `Add ${k}`, `data-kind="${k}"`)).join("")}</div><p class="help">Personalization uses declared variables such as {{ customer.first_name | default: "there" }}. Required sender, address and opt-out footer is added automatically.</p>`;
  }
  function markEmailEditorDraftUnsaved() {
    dirty = true;
    const publish = root.querySelector("[data-action=publish]");
    if (publish) publish.disabled = true;
    const status = root.querySelector("[data-draft-status]");
    if (status && !status.textContent.includes("Unsaved edits"))
      status.textContent += " · Unsaved edits";
  }
  function updateEmailEditorFieldValue(path, value) {
    const f = doc.flows.find((f) => f.id === flowId),
      t = doc.templates[emailId],
      parts = path.split(".");
    if (parts[0] === "htmlcopy") {
      const { parsed, nodes } = importedDraftCopy || importedCopy(t.html);
      const node = nodes[Number(parts[1])];
      if (node) {
        const previous = node.textContent.trim();
        node.textContent =
          (node.textContent.match(/^\s*/)?.[0] || "") +
          value +
          (node.textContent.match(/\s*$/)?.[0] || "");
        t.html = "<!doctype html>\n" + parsed.documentElement.outerHTML;
        if (previous && t.text.includes(previous))
          t.text = t.text.replace(previous, value);
      }
    }
    if (parts[0] === "htmllink") {
      const { parsed, nodes } = importedDraftCopy || importedCopy(t.html);
      const link = nodes[Number(parts[1])]?.parentElement.closest("a");
      if (link) {
        const previous = link.getAttribute("href");
        link.setAttribute("href", value);
        t.html = "<!doctype html>\n" + parsed.documentElement.outerHTML;
        if (previous && t.text.includes(previous))
          t.text = t.text.replace(previous, value);
      }
    }
    if (parts[0] === "delay") {
      const amount = root.querySelector(
        `[data-field="delay.${parts[1]}.amount"]`,
      );
      const unit = root.querySelector(`[data-field="delay.${parts[1]}.unit"]`);
      f.steps[Number(parts[1])].seconds =
        Number(amount.value) * Number(unit.value);
    }
    if (parts[0] === "delivery")
      doc.delivery[parts[1]] =
        ["inactivitySeconds", "globalCapCount", "globalCapDays"].includes(
          parts[1],
        )
          ? Number(value)
          : value;
    if (parts[0] === "template") {
      t[parts[1]] = value;
      if (parts[1] === "mode") renderEmailEditorWorkspace();
      if (parts[1] === "html") importedDraftCopy = importedCopy(t.html);
    }
    if (parts[0] === "design")
      t.design[parts[1]] = ["width", "radius"].includes(parts[1])
        ? Number(value)
        : value;
    if (parts[0] === "block") t.blocks[Number(parts[1])][parts[2]] = value;
    if (parts[0] === "step")
      f.steps[Number(parts[1])][parts[2]] =
        parts[2] === "seconds" ? Number(value) : value;
    if (parts[0] === "flow") {
      f[parts[1]] = value;
    }
    preview = null;
    const frame = root.querySelector("[data-current-preview]");
    if (frame && t)
      frame.srcdoc = t.mode === "html" ? t.html : visualPreview(t);
    markEmailEditorDraftUnsaved();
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
          dirty = false;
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
        throw Error("Remove this template from workflows first");
      delete doc.templates[emailId];
      emailId = "";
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
        name: "New workflow",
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
        emailId,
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
        if (
          href.includes("unsubscribe_url") ||
          href.includes("preferences_url")
        )
          continue;
        const words = node.textContent.trim();
        if (
          words.includes("store.postal_address") ||
          words.includes("unsubscribe_url") ||
          words.includes("preferences_url") ||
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
    markEmailEditorDraftUnsaved();
    renderEmailEditorWorkspace();
  }
  async function handleEmailEditorClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el || busy) return;
    const action = el.dataset.action;
    try {
      if (action === "view") {
        view = el.dataset.view;
        renderEmailEditorWorkspace();
        return;
      }
      if (action === "library") {
        editing = false;
        renderEmailEditorWorkspace();
        return;
      }
      if (action === "edit-template") {
        emailId = el.dataset.email;
        view = "templates";
        editing = true;
        renderEmailEditorWorkspace();
        return;
      }
      if (action === "save")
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
    } else if (el.dataset.field)
      updateEmailEditorFieldValue(
        el.dataset.field,
        el.type === "checkbox" ? el.checked : el.value,
      );
  }
  function handleEmailEditorTextInput(e) {
    if (
      e.target.dataset.field &&
      !["checkbox", "select-one", "color"].includes(e.target.type)
    )
      updateEmailEditorFieldValue(e.target.dataset.field, e.target.value);
  }
  const beforeUnload = (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  const beforeNavigate = (event) => {
    const link = event.target.closest("a[href]");
    if (
      dirty &&
      link &&
      !link.getAttribute("href").startsWith("#") &&
      !window.confirm("You have unsaved email edits. Leave without saving?")
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  window.addEventListener("beforeunload", beforeUnload);
  document.addEventListener("click", beforeNavigate, true);
  root.addEventListener("click", handleEmailEditorClick);
  root.addEventListener("change", handleEmailEditorFieldChange);
  root.addEventListener("input", handleEmailEditorTextInput);
  renderEmailEditorWorkspace();
  return {
    destroy() {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeNavigate, true);
      root.removeEventListener("click", handleEmailEditorClick);
      root.removeEventListener("change", handleEmailEditorFieldChange);
      root.removeEventListener("input", handleEmailEditorTextInput);
      root.innerHTML = "";
    },
  };
}
