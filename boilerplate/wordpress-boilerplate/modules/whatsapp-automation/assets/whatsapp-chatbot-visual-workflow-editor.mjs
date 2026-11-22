/** Render the editable chatbot map, message/choice controls and local conversation preview. */
import {
  validateWhatsAppChatbotWorkflowPackage,
  advanceWhatsAppChatbotConversation,
} from "./whatsapp-chatbot-workflow-engine.mjs";

// Same editor is shipped in the Shopify app and WordPress module.
export function mountWhatsAppChatbotWorkflowEditor(
  root,
  initial,
  onChange = () => {},
) {
  let bundle = structuredClone(initial),
    selected = bundle.graph.entry,
    locale = bundle.profile.default_language,
    conversation = null,
    previewCount = 0;
  const element = (tag, text, attrs = {}) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const button = (text, fn) => {
    const b = element("button", text, { type: "button" });
    b.addEventListener("click", fn);
    return b;
  };
  const style = element("style");
  style.textContent = `.wa-editor{font:14px/1.5 system-ui;color:#172e29;max-width:100%}.wa-editor *{box-sizing:border-box}.wa-toolbar,.wa-inline{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.wa-editor button{cursor:pointer;border:1px solid #b7cec5;background:#fff;border-radius:7px;padding:8px 12px;color:#173c30}.wa-editor button:hover{background:#eff8f3}.wa-editor button:focus-visible,.wa-editor input:focus-visible,.wa-editor select:focus-visible,.wa-editor textarea:focus-visible{outline:3px solid #31a577;outline-offset:2px}.wa-columns{display:grid;grid-template-columns:minmax(240px,1fr) minmax(260px,1fr);gap:18px;margin-top:16px;align-items:start}.wa-columns>.wa-panel:last-child{max-height:740px;overflow:auto}.wa-panel{border:1px solid #cbdcd4;padding:16px;border-radius:12px;background:#fff;min-width:0}.wa-editor label{display:grid;gap:5px;margin:12px 0}.wa-editor input,.wa-editor select,.wa-editor textarea{border:1px solid #aac5b6;border-radius:6px;padding:9px;font:inherit;width:100%;min-width:0}.wa-editor textarea{min-height:110px}.wa-map{overflow:auto;max-height:520px;background:#f3f8f5;border-radius:8px}.wa-map svg{display:block}.wa-node{cursor:pointer}.wa-node text{font:12px system-ui;fill:#18372e}.wa-node rect{fill:#fff;stroke:#a3c2b3;stroke-width:1.5}.wa-node[aria-pressed=true] rect{fill:#d7f5e6;stroke:#087b4f;stroke-width:2.5}.wa-error{color:#a51c30;background:#fff0f2;padding:10px;border-radius:8px}.wa-ok{color:#145b3e}.wa-bubble{background:#e6f5ec;border-radius:12px;padding:10px;margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.wa-preview{max-height:420px;overflow:auto}.wa-small{font-size:12px;color:#526a5f}.wa-edge{stroke:#88a99a;stroke-width:1;fill:none;opacity:.22}.wa-edge-active{stroke:#087b4f;stroke-width:2;opacity:1}.wa-choices{border-left:3px solid #d1e5da;padding-left:12px;margin:10px 0}@media(max-width:760px){.wa-columns{grid-template-columns:1fr}.wa-panel{padding:12px}}`;
  root.replaceChildren(style);
  root.classList.add("wa-editor");
  const toolbar = element("div", undefined, { class: "wa-toolbar" }),
    columns = element("div", undefined, { class: "wa-columns" }),
    mapPanel = element("section", undefined, { class: "wa-panel" }),
    detail = element("section", undefined, { class: "wa-panel" }),
    feedback = element("p", undefined, { role: "status" });
  root.append(toolbar, feedback, columns);
  columns.append(mapPanel, detail);
  const field = (
    parent,
    title,
    value,
    change,
    { type = "text", rows } = {},
  ) => {
    const label = element("label", title),
      input = element(rows ? "textarea" : "input");
    if (!rows) input.type = type;
    input.value = value ?? "";
    input.addEventListener("change", () => {
      change(input.value);
      notifyWhatsAppWorkflowDraftChanged();
    });
    label.append(input);
    parent.append(label);
    return input;
  };
  let controlId = 0;
  const select = (parent, title, value, choices, change) => {
    const id = `wa-select-${++controlId}`,
      wrap = element("div"),
      label = element("label", title, { for: id }),
      input = element("select", undefined, { id });
    for (const [key, text] of choices) {
      const option = element("option", text, { value: key });
      option.selected = key === value;
      input.append(option);
    }
    input.addEventListener("change", () => {
      change(input.value);
      notifyWhatsAppWorkflowDraftChanged();
      renderSelectedWhatsAppStepEditor();
      renderWhatsAppWorkflowMap();
    });
    wrap.append(label, input);
    parent.append(wrap);
    return input;
  };
  function notifyWhatsAppWorkflowDraftChanged() {
    onChange(structuredClone(bundle));
    try {
      validateWhatsAppChatbotWorkflowPackage(bundle);
      feedback.className = "wa-ok";
      feedback.textContent =
        "Draft checks pass. Save your draft, then publish when ready.";
    } catch (e) {
      feedback.className = "wa-error";
      feedback.textContent = e.message;
    }
    renderWhatsAppWorkflowMap();
  }
  const destinations = () => bundle.graph.nodes.map((n) => [n.id, n.id]);
  function renderWhatsAppWorkflowMap() {
    mapPanel.replaceChildren(
      element("h3", "Conversation map"),
      element("p", "Select a step to edit its message and routing.", {
        class: "wa-small",
      }),
    );
    const scroll = element("div", undefined, {
        class: "wa-map",
        tabindex: "0",
        "aria-label": "Scrollable workflow map",
      }),
      ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"),
      nodes = bundle.graph.nodes,
      width = 660,
      height = Math.ceil(nodes.length / 3) * 104 + 28;
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("aria-label", "Chatbot steps and connections");
    svg.setAttribute("role", "group");
    const positions = new Map(
      nodes.map((n, i) => [
        n.id,
        { x: 14 + (i % 3) * 216, y: 16 + Math.floor(i / 3) * 104 },
      ]),
    );
    for (const n of nodes) {
      const from = positions.get(n.id);
      for (const target of [
        n.next,
        ...(n.options ?? []).map((o) => o.to),
        ...Object.values(n.outcomes ?? {}),
      ].filter(Boolean)) {
        const to = positions.get(target);
        if (!to) continue;
        const path = document.createElementNS(ns, "path");
        path.setAttribute(
          "d",
          `M${from.x + 95},${from.y + 58} C${from.x + 95},${from.y + 84} ${to.x + 95},${to.y - 18} ${to.x + 95},${to.y}`,
        );
        path.setAttribute(
          "class",
          n.id === selected ? "wa-edge wa-edge-active" : "wa-edge",
        );
        const title = document.createElementNS(ns, "title");
        title.textContent = `${n.id} → ${target}`;
        path.append(title);
        svg.append(path);
      }
    }
    for (const n of nodes) {
      const p = positions.get(n.id),
        group = document.createElementNS(ns, "g");
      group.setAttribute("class", "wa-node");
      group.setAttribute("transform", `translate(${p.x},${p.y})`);
      group.setAttribute("tabindex", "0");
      group.setAttribute("role", "button");
      group.setAttribute("aria-label", `Edit ${n.id}, ${n.type}`);
      group.setAttribute("aria-pressed", String(selected === n.id));
      const rect = document.createElementNS(ns, "rect");
      for (const [k, v] of Object.entries({ width: 190, height: 58, rx: 8 }))
        rect.setAttribute(k, v);
      group.append(rect);
      for (const [text, y] of [
        [n.id.slice(0, 24), 23],
        [n.type, 43],
      ]) {
        const label = document.createElementNS(ns, "text");
        label.setAttribute("x", "10");
        label.setAttribute("y", y);
        label.textContent = text;
        group.append(label);
      }
      const choose = () => {
        selected = n.id;
        renderSelectedWhatsAppStepEditor();
        renderWhatsAppWorkflowMap();
      };
      group.addEventListener("click", choose);
      group.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        }
      });
      svg.append(group);
    }
    scroll.append(svg);
    mapPanel.append(scroll);
    const add = element("div", undefined, { class: "wa-inline" }),
      input = element("input", undefined, {
        "aria-label": "New step ID",
        placeholder: "new_step",
      });
    add.append(
      input,
      button("Add step", () => {
        if (
          !/^[a-z][a-z0-9_-]{0,79}$/.test(input.value) ||
          bundle.graph.nodes.some((n) => n.id === input.value)
        ) {
          feedback.textContent = "Choose a unique lowercase step ID.";
          return;
        }
        const id = input.value;
        bundle.graph.nodes.push({
          id,
          type: "message",
          message_id: id,
          next: bundle.graph.entry,
        });
        for (const lang of bundle.profile.languages)
          bundle.messages.push({
            id,
            locale: lang,
            kind: "text",
            body: "Write your message here.",
            labels: {},
            variables: [],
            fact_ids: [],
          });
        selected = id;
        notifyWhatsAppWorkflowDraftChanged();
        renderSelectedWhatsAppStepEditor();
      }),
    );
    mapPanel.append(add);
    const settings = element("details");
    settings.append(
      element("summary", "Entry, global commands and company facts"),
    );
    select(
      settings,
      "First step",
      bundle.graph.entry,
      destinations(),
      (v) => (bundle.graph.entry = v),
    );
    for (const key of Object.keys(bundle.graph.handlers))
      select(
        settings,
        `${key.replaceAll("_", " ")} route`,
        bundle.graph.handlers[key],
        destinations(),
        (v) => (bundle.graph.handlers[key] = v),
      );
    for (const key of ["menu", "human", "stop"])
      field(
        settings,
        `${key} commands (comma separated)`,
        bundle.graph.keywords[key].join(", "),
        (v) =>
          (bundle.graph.keywords[key] = v
            .split(",")
            .map((w) => w.trim())
            .filter(Boolean)),
      );
    for (const fact of bundle.profile.facts)
      field(
        settings,
        `Company fact: ${fact.id}`,
        fact.text,
        (v) => (fact.text = v),
        { rows: 3 },
      );
    mapPanel.append(settings);
  }
  function renderSelectedWhatsAppStepEditor() {
    detail.replaceChildren();
    const n = bundle.graph.nodes.find((n) => n.id === selected);
    if (!n) return;
    detail.append(
      element("h3", n.id),
      element("p", "Edits stay in the draft until you save and publish.", {
        class: "wa-small",
      }),
    );
    const types = ["message", "menu", "input", "handoff", "end"];
    if (!types.includes(n.type)) types.push(n.type);
    select(
      detail,
      "Step type",
      n.type,
      types.map((x) => [x, x]),
      (v) => {
        n.type = v;
        n.message_id ??= n.id;
        if (!bundle.messages.some((m) => m.id === n.message_id))
          for (const lang of bundle.profile.languages)
            bundle.messages.push({
              id: n.message_id,
              locale: lang,
              kind: "text",
              body: "Write your message here.",
              labels: {},
              variables: [],
              fact_ids: [],
            });
        delete n.options;
        delete n.capture;
        delete n.outcomes;
        delete n.capability;
        delete n.max_attempts;
        delete n.next;
        if (v === "message" || v === "input")
          n.next = bundle.graph.handlers.human;
        if (v === "menu")
          n.options = [{ id: "continue", to: bundle.graph.handlers.human }];
        if (v === "input") {
          n.capture = {
            field: n.id,
            validation: "short_text",
            max_length: 300,
          };
          n.max_attempts = 2;
          n.outcomes = {
            invalid: n.id,
            exhausted: bundle.graph.handlers.human,
          };
        }
        for (const m of bundle.messages.filter((m) => m.id === n.message_id)) {
          m.kind = v === "menu" ? "buttons" : "text";
          m.labels = v === "menu" ? { continue: "Continue" } : {};
          delete m.list_button;
        }
      },
    );
    const m = bundle.messages.find(
      (m) => m.id === n.message_id && m.locale === locale,
    );
    if (m) {
      select(
        detail,
        "Message language",
        locale,
        bundle.profile.languages.map((x) => [x, x]),
        (v) => {
          locale = v;
          conversation = null;
          thread.replaceChildren();
        },
      );
      field(detail, "Message", m.body, (v) => (m.body = v), { rows: 5 });
      if (n.type === "menu") {
        select(
          detail,
          "Choice layout",
          m.kind,
          [
            ["buttons", "Reply buttons (up to 3)"],
            ["list", "List (up to 10)"],
          ],
          (v) => {
            m.kind = v;
            if (v === "list") m.list_button ??= "Choose";
            else delete m.list_button;
          },
        );
        if (m.kind === "list")
          field(
            detail,
            "List opener label",
            m.list_button,
            (v) => (m.list_button = v),
          );
        for (const option of n.options) {
          const row = element("div", undefined, { class: "wa-choices" });
          field(
            row,
            `Label (${option.id})`,
            m.labels[option.id],
            (v) => (m.labels[option.id] = v),
          );
          select(
            row,
            "Goes to",
            option.to,
            destinations(),
            (v) => (option.to = v),
          );
          row.append(
            button("Remove choice", () => {
              n.options = n.options.filter((o) => o !== option);
              for (const copy of bundle.messages.filter(
                (c) => c.id === n.message_id,
              ))
                delete copy.labels[option.id];
              notifyWhatsAppWorkflowDraftChanged();
              renderSelectedWhatsAppStepEditor();
            }),
          );
          detail.append(row);
        }
        detail.append(
          button("Add choice", () => {
            const max = m.kind === "buttons" ? 3 : 10;
            if (n.options.length >= max) {
              feedback.textContent = `This layout supports ${max} choices.`;
              return;
            }
            let i = 1;
            while (n.options.some((o) => o.id === `choice_${i}`)) i++;
            const id = `choice_${i}`;
            n.options.push({ id, to: bundle.graph.handlers.human });
            for (const copy of bundle.messages.filter(
              (c) => c.id === n.message_id,
            ))
              copy.labels[id] = "New choice";
            notifyWhatsAppWorkflowDraftChanged();
            renderSelectedWhatsAppStepEditor();
          }),
        );
      }
      if (m.variables.length) {
        detail.append(
          element(
            "p",
            "Variables retain their verified data bindings. Edit company facts on the left; unavailable runtime data routes to human support.",
            { class: "wa-small" },
          ),
        );
        for (const variable of m.variables) {
          const row = element("div", undefined, { class: "wa-choices" });
          row.append(
            element("strong", `{{${variable.name}}} · ${variable.source}`),
          );
          field(
            row,
            "Maximum variable length",
            variable.max_length,
            (v) => (variable.max_length = Number(v)),
            { type: "number" },
          );
          row.append(
            button("Remove variable binding", () => {
              m.variables = m.variables.filter((v) => v !== variable);
              notifyWhatsAppWorkflowDraftChanged();
              renderSelectedWhatsAppStepEditor();
            }),
          );
          detail.append(row);
        }
      }
    } else
      detail.append(
        element(
          "p",
          "This is an integration boundary. Unavailable integrations follow their fallback route; no private data is invented.",
        ),
      );
    if (n.next)
      select(detail, "Next step", n.next, destinations(), (v) => (n.next = v));
    for (const outcome of Object.keys(n.outcomes ?? {}))
      select(
        detail,
        `When ${outcome}`,
        n.outcomes[outcome],
        destinations(),
        (v) => (n.outcomes[outcome] = v),
      );
    if (n.capture) {
      select(
        detail,
        "Accepted input",
        n.capture.validation,
        [
          ["reference", "Reference"],
          ["short_text", "Short text"],
        ],
        (v) => (n.capture.validation = v),
      );
      field(
        detail,
        "Maximum input length",
        n.capture.max_length,
        (v) => (n.capture.max_length = Number(v)),
        { type: "number" },
      );
      field(
        detail,
        "Attempts before handoff",
        n.max_attempts,
        (v) => (n.max_attempts = Number(v)),
        { type: "number" },
      );
    }
    detail.append(
      button("Delete step", () => {
        if (
          Object.values(bundle.graph.handlers).includes(n.id) ||
          bundle.graph.entry === n.id
        ) {
          feedback.textContent =
            "Choose another entry/handler before deleting this step.";
          return;
        }
        bundle.graph.nodes = bundle.graph.nodes.filter((x) => x !== n);
        selected = bundle.graph.entry;
        notifyWhatsAppWorkflowDraftChanged();
        renderSelectedWhatsAppStepEditor();
      }),
    );
  }
  toolbar.append(
    element("strong", "Workflow editor"),
    button("Check draft", notifyWhatsAppWorkflowDraftChanged),
  );
  toolbar.append(
    button("Download draft bundle", () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(bundle, null, 2)], {
          type: "application/json",
        }),
      );
      const link = element("a", undefined, {
        href: url,
        download: "whatsapp-draft.json",
      });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }),
  );
  const file = element("input", undefined, {
    type: "file",
    accept: ".json,application/json",
    "aria-label": "Import WhatsApp bundle",
  });
  file.addEventListener("change", async () => {
    try {
      if (!file.files?.[0] || file.files[0].size > 2_000_000)
        throw new Error("Choose a bundle below 2 MB");
      bundle = validateWhatsAppChatbotWorkflowPackage(
        JSON.parse(await file.files[0].text()),
      );
      selected = bundle.graph.entry;
      locale = bundle.profile.default_language;
      conversation = null;
      notifyWhatsAppWorkflowDraftChanged();
      renderWhatsAppWorkflowMap();
      renderSelectedWhatsAppStepEditor();
    } catch (e) {
      feedback.className = "wa-error";
      feedback.textContent = e.message;
    }
  });
  toolbar.append(file);
  const preview = element("section", undefined, { class: "wa-panel" }),
    thread = element("div", undefined, {
      class: "wa-preview",
      "aria-live": "polite",
    }),
    input = element("input", undefined, {
      "aria-label": "Preview customer reply",
      placeholder: "Type a test reply",
    });
  preview.append(
    element("h3", "Test the conversation"),
    element("p", "Preview only. No WhatsApp messages are sent.", {
      class: "wa-small",
    }),
    thread,
  );
  const send = (kind, text, choice) => {
    try {
      const checked = validateWhatsAppChatbotWorkflowPackage(bundle);
      if (!conversation) checked.profile.default_language = locale;
      const result = advanceWhatsAppChatbotConversation(
        checked,
        conversation,
        { kind, text, choice, contact: "15550001111", timestamp: Date.now() },
        {
          revision: "preview",
          token: `preview${previewCount++}`,
          now: Date.now(),
        },
      );
      conversation = result.conversation;
      for (const outgoing of result.outgoing) {
        const bubble = element("div", outgoing.body, { class: "wa-bubble" });
        const a = outgoing.payload.interactive?.action;
        const choices =
          a?.buttons?.map((b) => b.reply) ??
          a?.sections?.flatMap((s) => s.rows) ??
          [];
        for (const item of choices)
          bubble.append(button(item.title, () => send("choice", "", item.id)));
        thread.append(bubble);
      }
      thread.append(
        element("p", `Conversation: ${conversation.status}`, {
          class: "wa-small",
        }),
      );
      thread.scrollTop = thread.scrollHeight;
    } catch (e) {
      thread.append(element("p", e.message, { class: "wa-error" }));
    }
  };
  const previewActions = element("div", undefined, { class: "wa-inline" });
  previewActions.append(
    input,
    button("Send test reply", () => {
      send("text", input.value);
      input.value = "";
    }),
    button("Restart preview", () => {
      conversation = null;
      thread.replaceChildren();
      send("text", "Hello");
    }),
  );
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      send("text", input.value);
      input.value = "";
    }
  });
  preview.append(previewActions);
  root.append(preview);
  notifyWhatsAppWorkflowDraftChanged();
  renderWhatsAppWorkflowMap();
  renderSelectedWhatsAppStepEditor();
  return {
    destroy() {
      root.replaceChildren();
    },
    getBundle() {
      return structuredClone(bundle);
    },
  };
}
