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
const css = `.ae{font:14px/1.5 Arial,sans-serif;color:#202223}.ae *{box-sizing:border-box}.ae .bar,.ae .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ae .bar{justify-content:space-between;padding:16px;background:#f4f6f8;border:1px solid #ddd}.ae .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;margin-top:18px}.ae .card{padding:18px;border:1px solid #ddd;border-radius:6px;background:#fff;min-width:0}.ae h2{font-size:18px;margin:0 0 14px}.ae h3{font-size:15px;margin:12px 0}.ae label{display:block;margin:10px 0}.ae input:not([type=checkbox]),.ae select,.ae textarea{font:inherit;display:block;width:100%;max-width:100%;min-width:0;padding:9px;border:1px solid #999;border-radius:4px;background:white;color:#202223}.ae input[type=color]{height:42px;padding:4px}.ae textarea{min-height:85px}.ae textarea.code{font:12px/1.5 monospace;min-height:230px}.ae button{font:600 13px Arial;min-height:38px;padding:8px 13px;background:#fff;border:1px solid #aaa;border-radius:4px;color:#202223;cursor:pointer}.ae button.primary{background:#234ea6;color:white;border-color:#234ea6}.ae button:disabled{opacity:.5;cursor:default}.ae button:focus-visible,.ae input:focus-visible,.ae select:focus-visible,.ae textarea:focus-visible{outline:3px solid #005bd3;outline-offset:2px}.ae small,.ae .help{color:#62666a}.ae .steps{padding:0;list-style:none}.ae .step,.ae .block{padding:12px;margin:8px 0;border:1px solid #ddd;background:#fafafa;border-radius:4px}.ae .status{min-height:28px;padding:8px}.ae .error{color:#b01818}.ae .success{color:#11603b}.ae .cols{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ae iframe{width:100%;height:650px;border:1px solid #ddd;background:white}.ae .full{grid-column:1/-1}.ae code{word-break:break-all}.ae .warning{background:#fff5db;padding:10px}.ae .inline{display:inline-flex;gap:8px;align-items:center}.ae .inline input{display:inline;width:auto}@media(max-width:800px){.ae .grid{grid-template-columns:minmax(0,1fr)}.ae .cols{grid-template-columns:1fr}.ae .bar{align-items:flex-start}}`;
export function mountEmailTemplateAndSequenceEditor(root, initial, endpoint) {
  let state = cloneEmailEditorDocument(initial),
    doc = cloneEmailEditorDocument(initial.document),
    flowId = doc.flows[0]?.id || "",
    emailId = Object.keys(doc.templates)[0] || "",
    dirty = false,
    busy = false,
    notice = "";
  let preview = null;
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
    root.innerHTML = `<style>${css}</style><div class="ae"><div class="bar"><div><strong>Email marketing editor</strong><br><small data-draft-status>Draft version ${state.version} · ${state.publishedRevision ? "Published version available" : "No published version"} · Sending ${state.active ? "active" : "paused"}${dirty ? " · Unsaved edits" : ""}</small></div><div class="row">${button("save", "Save draft", 'class="primary"')}${button("preview", "Preview email")}${button("publish", "Publish saved draft", dirty ? "disabled" : "")}${button("discard", "Reload saved draft")}${state.supportsActivation ? button("activate", "Activate published version") + button("pause", "Pause sending") : ""}</div></div><div role="status" aria-live="polite" class="status ${notice.startsWith("Error:") ? "error" : "success"}">${escapeEmailEditorHtml(notice)}</div><p class="warning">Publishing pauses sending and cancels old queued work. Review the preview, then explicitly activate the published version. Authentication, consent, suppression and recovery purchase-stop rules cannot be removed here.</p><div class="grid"><section class="card"><h2>Email templates</h2><label>Choose template<select data-select="email">${Object.entries(
      doc.templates,
    )
      .map(
        ([key, v]) =>
          `<option value="${escapeEmailEditorHtml(key)}" ${key === emailId ? "selected" : ""}>${escapeEmailEditorHtml(key)} — ${escapeEmailEditorHtml(v.subject)}</option>`,
      )
      .join(
        "",
      )}</select></label><div class="row">${button("new-email", "Add template")}${button("remove-email", "Delete unused template")}</div>${t ? `${input("Subject", "template.subject", t.subject)}<label>Editing mode<select data-field="template.mode">${options(["html", "designer"], t.mode)}</select></label><p class="help">HTML keeps the imported layout. The visual designer rebuilds the layout from editable blocks and styling; your saved/published versions remain available.</p>${t.mode === "html" ? textarea("HTML content and design", "template.html", t.html, true) + textarea("Plain-text alternative", "template.text", t.text) + button("convert", "Convert imported content to visual blocks") : renderEmailTemplateDesignControls(t)}` : "<p>Add a workflow or template to begin.</p>"}</section><section class="card"><h2>Email sequences</h2><label>Choose workflow<select data-select="flow">${doc.flows.map((v) => `<option value="${escapeEmailEditorHtml(v.id)}" ${v.id === flowId ? "selected" : ""}>${escapeEmailEditorHtml(v.name)}</option>`).join("")}</select></label><div class="row">${button("new-flow", "Add workflow")}${button("delete-flow", "Delete workflow")}</div>${f ? `${input("Workflow name", "flow.name", f.name)}<label class="inline"><input type="checkbox" data-field="flow.enabled" ${f.enabled ? "checked" : ""}> Enable this workflow</label><label>Trigger event<select data-field="flow.trigger">${options(events, f.trigger)}</select></label><p class="help">Events require verified platform adapters. Login is not consent. Abandonment begins after the configured inactivity threshold; waits below are additional delays.</p><ol class="steps">${f.steps.map((s, i) => `<li class="step"><div class="row"><strong>${i + 1}. ${s.type === "wait" ? "Wait" : "Send email"}</strong>${button("step-up", "↑", `data-index="${i}" aria-label="Move step ${i + 1} up"`)}${button("step-down", "↓", `data-index="${i}" aria-label="Move step ${i + 1} down"`)}${button("step-delete", "Remove", `data-index="${i}"`)}</div>${s.type === "wait" ? input("Delay in seconds", `step.${i}.seconds`, s.seconds, "number") : `<label>Template<select data-field="step.${i}.emailId">${options(Object.keys(doc.templates), s.emailId)}</select></label>`}</li>`).join("")}</ol><div class="row">${button("add-wait", "Add wait")}${button("add-send", "Add email")}</div><p class="help">Use a wait between emails. Supported sequences are linear, with delays up to 30 days total. New versions do not automatically replay completed once-per-subject campaigns.</p>` : "<p>No workflows yet.</p>"}</section><section class="card full"><h2>Sender and delivery settings</h2><p class="help">Business values are published with this package. Provider credentials remain server-only. Unknown values may remain blank in a draft, but block activation.</p><div class="cols">${[
      ["storeName", "Store name"],
      ["storeUrl", "Public store URL"],
      ["fromName", "Sender name"],
      ["fromAddress", "Sender email"],
      ["replyTo", "Reply-to email"],
      ["postalAddress", "Postal address"],
      ["preferencesUrl", "Preferences URL"],
    ]
      .map(([k, label]) => input(label, "delivery." + k, doc.delivery[k]))
      .join(
        "",
      )}${input("Abandonment inactivity (seconds)", "delivery.inactivitySeconds", doc.delivery.inactivitySeconds, "number")}</div></section><section class="card full"><h2>Preview</h2><p class="help">Uses synthetic customer data; this does not send an email.</p>${preview ? `<h3>${escapeEmailEditorHtml(preview.subject)}</h3><iframe title="Email draft preview" sandbox="" referrerpolicy="no-referrer"></iframe><details><summary>Plain text</summary><pre style="white-space:pre-wrap">${escapeEmailEditorHtml(preview.text)}</pre></details>` : "<p>Save or preview your selected template to inspect the result.</p>"}</section><section class="card"><h2>Published history</h2><p class="help">Restore copies an earlier published version into the draft. It does not activate or publish it.</p>${state.history.map((h) => `<p><code>${escapeEmailEditorHtml(h.id)}</code><br>${escapeEmailEditorHtml(new Date(h.createdAt).toLocaleString())} ${button("restore", "Restore to draft", `data-id="${escapeEmailEditorHtml(h.id)}"`)}</p>`).join("") || "<p>No published versions.</p>"}</section><section class="card"><h2>Import an agent package</h2><p>Merchant edits stay saved until you explicitly replace the draft. Import never changes the current published version.</p><input type="file" accept="application/json,.json" data-file="bundle" aria-label="Agent bundle JSON"><label class="inline"><input type="checkbox" data-confirm> Replace my current draft with this import</label>${button("import", "Import into draft")}</section></div></div>`;
    if (preview) {
      const frame = root.querySelector("iframe");
      frame.srcdoc = preview.html;
    }
    if (busy)
      root
        .querySelectorAll("button,input,select,textarea")
        .forEach((x) => (x.disabled = true));
  }
  function renderEmailTemplateDesignControls(t) {
    const d = t.design;
    return `<h3>Design settings</h3><div class="cols">${["background", "surface", "text", "accent"].map((k) => input(k[0].toUpperCase() + k.slice(1) + " color", "design." + k, d[k], "color")).join("")}${input("Email width (320–800px)", "design.width", d.width, "number")}${input("Corner radius (0–32px)", "design.radius", d.radius, "number")}</div><label>Email-safe font<select data-field="design.font">${options(["Arial, Helvetica, sans-serif", "Georgia, serif", "Verdana, Geneva, sans-serif"], d.font)}</select></label><label>Alignment<select data-field="design.align">${options(["left", "center"], d.align)}</select></label>${input("Logo URL (HTTPS, optional)", "design.logoUrl", d.logoUrl)}${input("Logo alternative text", "design.logoAlt", d.logoAlt)}<h3>Content blocks</h3>${t.blocks.map((b, i) => `<div class="block"><div class="row"><strong>${escapeEmailEditorHtml(b.type)}</strong>${button("block-up", "↑", `data-index="${i}" aria-label="Move block ${i + 1} up"`)}${button("block-down", "↓", `data-index="${i}" aria-label="Move block ${i + 1} down"`)}${button("block-delete", "Remove", `data-index="${i}"`)}</div>${["heading", "paragraph", "button"].includes(b.type) ? textarea("Text", `block.${i}.text`, b.text || "") : ""}${["button", "image"].includes(b.type) ? input(b.type === "image" ? "Image URL" : "Button URL", `block.${i}.url`, b.url || "") : ""}${b.type === "image" ? input("Alternative text", `block.${i}.alt`, b.alt || "") : ""}</div>`).join("")}<div class="row">${["heading", "paragraph", "button", "image", "divider"].map((k) => button("new-block", `Add ${k}`, `data-kind="${k}"`)).join("")}</div><p class="help">Personalization uses declared variables such as {{ customer.first_name | default: "there" }}. Required sender, address and opt-out footer is added automatically.</p>`;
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
    if (parts[0] === "delivery")
      doc.delivery[parts[1]] =
        parts[1] === "inactivitySeconds" ? Number(value) : value;
    if (parts[0] === "template") {
      t[parts[1]] = value;
      if (parts[1] === "mode") renderEmailEditorWorkspace();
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
      if (intent === "preview") preview = r.preview;
      else {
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
    if (action === "new-email") createEditableEmailTemplate();
    else if (action === "remove-email") {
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
  root.addEventListener("click", handleEmailEditorClick);
  root.addEventListener("change", handleEmailEditorFieldChange);
  root.addEventListener("input", handleEmailEditorTextInput);
  renderEmailEditorWorkspace();
  return {
    destroy() {
      root.removeEventListener("click", handleEmailEditorClick);
      root.removeEventListener("change", handleEmailEditorFieldChange);
      root.removeEventListener("input", handleEmailEditorTextInput);
      root.innerHTML = "";
    },
  };
}
