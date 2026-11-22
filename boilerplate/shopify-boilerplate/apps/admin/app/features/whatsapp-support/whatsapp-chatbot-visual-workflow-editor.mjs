import { layoutWhatsAppWorkflowMap } from "./whatsapp-workflow-map-layout.mjs";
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
    previewCount = 0,
    zoom = 0.75,
    selectedPathOnly = true,
    mapView = "map";
  const originalBundleJson = JSON.stringify(bundle);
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
  style.textContent = `.wa-editor{font:14px/1.55 'DM Sans',Inter,system-ui;color:#172e29;max-width:100%}.wa-editor *{box-sizing:border-box}.wa-toolbar,.wa-inline{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.wa-editor button{cursor:pointer;border:1px solid #b7cec5;background:#fff;border-radius:7px;padding:8px 12px;color:#173c30}.wa-editor button:hover{background:#eff8f3}.wa-editor button:focus-visible,.wa-editor input:focus-visible,.wa-editor select:focus-visible,.wa-editor textarea:focus-visible{outline:3px solid #31a577;outline-offset:2px}.wa-columns{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(250px,1fr);gap:18px;margin-top:16px;align-items:start}.wa-columns>.wa-panel:last-child{max-height:740px;overflow:auto}.wa-panel{border:1px solid #cbdcd4;padding:16px;border-radius:12px;background:#fff;min-width:0}.wa-editor label{display:grid;gap:5px;margin:12px 0}.wa-editor input,.wa-editor select,.wa-editor textarea{border:1px solid #aac5b6;border-radius:6px;padding:9px;font:inherit;width:100%;min-width:0}.wa-editor textarea{min-height:110px}.wa-map{overflow:auto;height:540px;background:#f3f8f5;border-radius:8px}.wa-map svg{display:block}.wa-node{cursor:pointer}.wa-node text{font:12px system-ui;fill:#18372e}.wa-node rect{fill:#fff;stroke:#a3c2b3;stroke-width:1.5}.wa-node[aria-pressed=true] rect{fill:#d7f5e6;stroke:#087b4f;stroke-width:2.5}.wa-error{color:#a51c30;background:#fff0f2;padding:10px;border-radius:8px}.wa-ok{color:#145b3e}.wa-bubble{background:#e6f5ec;border-radius:12px;padding:10px;margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.wa-preview{max-height:420px;overflow:auto}.wa-small{font-size:12px;color:#526a5f}.wa-edge{stroke:#88a99a;stroke-width:1.5;fill:none;opacity:.7}.wa-edge-active{stroke:#087b4f;stroke-width:2;opacity:1}.wa-choices{border-left:3px solid #d1e5da;padding-left:12px;margin:10px 0}@media(max-width:760px){.wa-columns{grid-template-columns:1fr}.wa-panel{padding:12px}}`;
  style.textContent += `.wa-map{background-color:#f6f8f4;background-image:radial-gradient(#c9d7c8 .8px,transparent .8px);background-size:18px 18px;border:1px solid #e2e7e0;overscroll-behavior:contain;scrollbar-gutter:stable}.wa-map svg{max-width:none}.wa-node text{font-family:inherit;fill:#20221c;font-size:13px}.wa-node .wa-node-type{font-size:10px;fill:#657c69}.wa-node .wa-node-body{font-size:10px;fill:#647166}.wa-node rect{stroke:#bdcebe;stroke-width:1;filter:drop-shadow(0 2px 2px #19372208)}.wa-node[aria-pressed=true] rect{fill:#edf5ef;stroke:#075c3f;stroke-width:2}.wa-edge-active{stroke:#075c3f;stroke-width:2.3}.wa-edge-label{font:10px 'DM Sans',system-ui;fill:#506d59;paint-order:stroke;stroke:#f6f8f4;stroke-width:5px;stroke-linejoin:round}.wa-map-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:16px 0 10px}.wa-map-controls button{font-size:11px;min-height:32px;padding:6px 9px}.wa-zoom-label{font-size:11px;color:#647166;min-width:34px;text-align:center}.wa-step-list{list-style:none;padding:0;max-height:540px;overflow:auto}.wa-step-list li{margin:8px 0}.wa-step-list button{text-align:left;width:100%;display:block;font:inherit}.wa-step-list small{display:block;font-size:11px;color:#647166}.wa-step-list button[aria-pressed=true]{background:#edf5ef;border-color:#075c3f}.wa-toolbar{padding:12px 15px;border:1px solid #e2e7e0;border-radius:10px;background:#fff}.wa-toolbar input[type=file]{width:auto;max-width:210px;font-size:10px}.wa-toolbar strong{margin-right:auto}.wa-columns{gap:16px}.wa-panel{border-color:#e2e7e0;border-radius:11px}.wa-panel h3{font-size:15px;margin-top:0}.wa-editor details{border:1px solid #e2e7e0;border-radius:8px;padding:12px;margin-top:16px}.wa-editor summary{font-size:12px;cursor:pointer;font-weight:600;color:#36553e}.wa-editor .wa-preview-panel{margin-top:18px}.wa-editor .wa-preview-panel[hidden]{display:none}.wa-editor .wa-inline{margin-top:14px}.wa-editor .wa-inline>input{flex:1;min-width:120px}.wa-editor .wa-bubble{background:#edf5ef;padding:14px;border-radius:12px 12px 12px 2px}.wa-small{color:#647166}.wa-editor .wa-panel>button:last-child{margin-top:15px}.wa-editor .wa-node-type-badge{fill:#edf5ef}.wa-editor .wa-map-legend{display:flex;gap:14px;font-size:10px;color:#647166;flex-wrap:wrap;margin-top:10px}.wa-map-legend span:before{content:'';display:inline-block;width:14px;height:2px;background:#7a9b85;margin-right:5px;vertical-align:middle}.wa-map-legend span:last-child:before{background:#075c3f}.wa-editor input,.wa-editor select,.wa-editor textarea{border-color:#cdd8cc}.wa-editor button{border-color:#ccd6cb;border-radius:7px;font:600 11px/1.4 inherit;font-family:inherit}.wa-editor .wa-toolbar button{background:#075c3f;color:#fff;border-color:#075c3f}.wa-preview-chat-toggle{margin-left:auto}@media(max-width:1100px){.wa-columns{grid-template-columns:minmax(0,1fr)}.wa-columns>.wa-panel:last-child{max-height:none}.wa-map{height:430px}}`;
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
    input.addEventListener("input", () => {
      change(input.value);
      onChange(structuredClone(bundle));
    });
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
  const destinations = () =>
    bundle.graph.nodes.map((n) => [
      n.id,
      n.id.replaceAll("_", " ").replaceAll("-", " "),
    ]);
  function renderWhatsAppWorkflowMap() {
    const previousScroll = mapPanel.querySelector(".wa-map");
    const oldScroll = {
      left: previousScroll?.scrollLeft || 0,
      top: previousScroll?.scrollTop || 0,
    };
    mapPanel.replaceChildren(
      element("h3", "Your conversation, step by step"),
      element(
        "p",
        "Follow the arrows. Select a step to change its message, choices or next destination.",
        { class: "wa-small" },
      ),
    );
    const layout = layoutWhatsAppWorkflowMap(bundle.graph);
    const scroll = element("div", undefined, {
      class: "wa-map",
      tabindex: "0",
      "aria-label":
        "Workflow map. Scroll to pan; use zoom controls to change scale.",
    });
    const controls = element("div", undefined, { class: "wa-map-controls" });
    const label = element("span", `${Math.round(zoom * 100)}%`, {
      class: "wa-zoom-label",
      "aria-live": "polite",
    });
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "Chatbot steps and labeled connections");
    const applyZoom = (value) => {
      zoom = Math.max(0.1, Math.min(2, value));
      svg.setAttribute("width", String(layout.width * zoom));
      svg.setAttribute("height", String(layout.height * zoom));
      label.textContent = `${Math.round(zoom * 100)}%`;
    };
    const zoomOut = button("−", () => applyZoom(zoom - 0.15));
    zoomOut.setAttribute("aria-label", "Zoom out");
    const zoomIn = button("+", () => applyZoom(zoom + 0.15));
    zoomIn.setAttribute("aria-label", "Zoom in");
    controls.append(
      zoomOut,
      label,
      zoomIn,
      button("Fit map", () => {
        applyZoom(
          Math.min(
            (scroll.clientWidth - 24) / layout.width,
            (scroll.clientHeight - 24) / layout.height,
            1,
          ),
        );
        scroll.scrollTo(0, 0);
      }),
      button("100%", () => applyZoom(1)),
      button(
        selectedPathOnly ? "Show all paths" : "Focus selected step",
        () => {
          selectedPathOnly = !selectedPathOnly;
          renderWhatsAppWorkflowMap();
        },
      ),
      button(mapView === "map" ? "Step list" : "Map view", () => {
        mapView = mapView === "map" ? "list" : "map";
        renderWhatsAppWorkflowMap();
      }),
    );
    mapPanel.append(controls);
    const svgElement = (tag, attrs = {}, text) => {
      const child = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs))
        child.setAttribute(key, String(value));
      if (text !== undefined) child.textContent = text;
      return child;
    };
    // Marker IDs are unique per editor instance to support multiple mounted maps.
    const markerId = `wa-arrow-${(root.dataset.mapId ||= crypto.randomUUID())}`;
    const defs = svgElement("defs"),
      marker = svgElement("marker", {
        id: markerId,
        markerWidth: 8,
        markerHeight: 8,
        refX: 7,
        refY: 4,
        orient: "auto",
        markerUnits: "userSpaceOnUse",
      });
    marker.append(
      svgElement("path", { d: "M0,0 L8,4 L0,8 Z", fill: "#628b70" }),
    );
    defs.append(marker);
    svg.append(defs);
    for (const [index, edge] of layout.edges.entries()) {
      const from = layout.positions.get(edge.from),
        to = layout.positions.get(edge.to);
      if (!from || !to) continue;
      const outgoing = layout.edges.filter((item) => item.from === edge.from);
      const offset = outgoing.indexOf(edge);
      const y1 = from.y + 35 + offset * Math.min(12, 48 / outgoing.length),
        y2 = to.y + 47;
      const x1 = from.x + layout.nodeWidth,
        x2 = to.x;
      const forward = x2 > x1;
      const bend = forward
        ? (x1 + x2) / 2
        : Math.max(x1, to.x + layout.nodeWidth) + 35 + (index % 5) * 10;
      const routeY =
        Math.max(from.y, to.y) + layout.nodeHeight + 25 + (index % 3) * 10;
      const d = forward
        ? `M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2},${y2}`
        : `M${x1},${y1} C${bend},${y1} ${bend},${routeY} ${x1},${routeY} L${x2 - 20},${routeY} Q${x2 - 35},${routeY} ${x2 - 35},${y2 + 15} Q${x2 - 35},${y2} ${x2},${y2}`;
      const relevant = edge.from === selected || edge.to === selected;
      const path = svgElement("path", {
        d,
        class: relevant ? "wa-edge wa-edge-active" : "wa-edge",
        "marker-end": `url(#${markerId})`,
        ...(forward ? {} : { "stroke-dasharray": "5 4" }),
        ...(selectedPathOnly && !relevant
          ? { opacity: 0.1, style: "opacity:.1" }
          : {}),
      });
      const message = bundle.messages.find(
        (m) =>
          m.id ===
            bundle.graph.nodes.find((n) => n.id === edge.from)?.message_id &&
          m.locale === locale,
      );
      const text = edge.choice
        ? message?.labels?.[edge.choice] || edge.label
        : edge.label;
      path.append(
        svgElement("title", {}, `${edge.from}: ${text} → ${edge.to}`),
      );
      svg.append(path);
      if (!selectedPathOnly || relevant)
        svg.append(
          svgElement(
            "text",
            {
              x: forward ? bend : x1 - 5,
              y: forward ? (y1 + y2) / 2 - 8 : routeY - 5,
              "text-anchor": "middle",
              class: "wa-edge-label",
            },
            text.length > 20 ? text.slice(0, 19) + "…" : text,
          ),
        );
    }
    const readable = (id) => id.replaceAll("_", " ").replaceAll("-", " ");
    const selectNode = (id) => {
      selected = id;
      renderSelectedWhatsAppStepEditor();
      renderWhatsAppWorkflowMap();
      mapPanel
        .querySelector(`[data-step-id="${id}"]`)
        ?.focus({ preventScroll: true });
    };
    for (const node of bundle.graph.nodes) {
      const position = layout.positions.get(node.id);
      const group = svgElement("g", {
        class: "wa-node",
        transform: `translate(${position.x},${position.y})`,
        tabindex: "0",
        role: "button",
        "aria-label": `Edit ${readable(node.id)}, ${node.type}`,
        "aria-pressed": selected === node.id,
        "data-step-id": node.id,
      });
      group.append(
        svgElement("rect", {
          width: layout.nodeWidth,
          height: layout.nodeHeight,
          rx: 10,
        }),
      );
      group.append(
        svgElement(
          "text",
          { x: 15, y: 22, class: "wa-node-type" },
          `${node.id === bundle.graph.entry ? "START · " : ""}${{ message: "SEND MESSAGE", menu: "CUSTOMER CHOOSES", input: "COLLECT A REPLY", handoff: "HAND OVER TO TEAM", end: "END CONVERSATION", lookup: "LOOKUP · FALLBACK", decision: "CONDITION · FALLBACK" }[node.type] || node.type.toUpperCase()}`,
        ),
      );
      group.append(
        svgElement("text", { x: 15, y: 46 }, readable(node.id).slice(0, 27)),
      );
      const message = bundle.messages.find(
        (m) => m.id === node.message_id && m.locale === locale,
      );
      group.append(
        svgElement(
          "text",
          { x: 15, y: 70, class: "wa-node-body" },
          (message?.body || "Select to edit routing").slice(0, 32) +
            (message?.body?.length > 32 ? "…" : ""),
        ),
      );
      group.addEventListener("click", () => selectNode(node.id));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectNode(node.id);
        }
      });
      svg.append(group);
    }
    applyZoom(zoom);
    scroll.style.cursor = "grab";
    let dragStart = null;
    scroll.addEventListener("pointerdown", (event) => {
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        event.target.closest(".wa-node")
      )
        return;
      dragStart = {
        x: event.clientX,
        y: event.clientY,
        left: scroll.scrollLeft,
        top: scroll.scrollTop,
      };
      scroll.setPointerCapture(event.pointerId);
      scroll.style.cursor = "grabbing";
      event.preventDefault();
    });
    scroll.addEventListener("pointermove", (event) => {
      if (dragStart) {
        scroll.scrollLeft = dragStart.left - event.clientX + dragStart.x;
        scroll.scrollTop = dragStart.top - event.clientY + dragStart.y;
      }
    });
    const endDrag = () => {
      dragStart = null;
      scroll.style.cursor = "grab";
    };
    scroll.addEventListener("pointerup", endDrag);
    scroll.addEventListener("pointercancel", endDrag);
    scroll.addEventListener("keydown", (event) => {
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        applyZoom(zoom + 0.15);
      }
      if (event.key === "-") {
        event.preventDefault();
        applyZoom(zoom - 0.15);
      }
    });
    scroll.append(svg);
    if (mapView === "map") {
      mapPanel.append(scroll);
      scroll.scrollLeft = oldScroll.left;
      scroll.scrollTop = oldScroll.top;
    } else {
      const list = element("ol", undefined, {
        class: "wa-step-list",
        "aria-label": "Workflow step list",
      });
      for (const node of bundle.graph.nodes) {
        const item = element("li"),
          choose = button(readable(node.id), () => selectNode(node.id));
        choose.setAttribute("aria-pressed", String(node.id === selected));
        choose.dataset.stepId = node.id;
        choose.append(
          element(
            "small",
            `${node.type} · ${
              layout.edges
                .filter((edge) => edge.from === node.id)
                .map((edge) => `${readable(edge.label)} → ${readable(edge.to)}`)
                .join(" · ") || "Conversation finishes here"
            }`,
          ),
        );
        item.append(choose);
        list.append(item);
      }
      mapPanel.append(list);
    }
    const legend = element("div", undefined, { class: "wa-map-legend" });
    legend.append(
      element(
        "span",
        "Arrows show the next step. Dashed paths are returns or retries.",
      ),
      element("span", "Selected step connections"),
    );
    mapPanel.append(legend);
    const addDetails = element("details");
    addDetails.append(element("summary", "Add a conversation step"));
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
    addDetails.append(add);
    mapPanel.append(addDetails);
    const settings = element("details");
    settings.append(
      element("summary", "Business information & global replies"),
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
      element("h3", "Edit step · " + n.id.replaceAll("_", " ")),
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
      types.map((x) => [
        x,
        {
          message: "Send a message",
          menu: "Offer choices",
          input: "Collect a reply",
          handoff: "Hand over to the team",
          end: "Finish the conversation",
          lookup: "Look up information (fallback)",
          decision: "Check a condition (fallback)",
        }[x] || x,
      ]),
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
          const row = element("details", undefined, { class: "wa-choices" });
          row.append(element("summary", m.labels[option.id] || option.id));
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
  preview.classList.add("wa-preview-panel");
  preview.hidden = true;
  const togglePreview = button("Test conversation", () => {
    preview.hidden = !preview.hidden;
    togglePreview.textContent = preview.hidden
      ? "Test conversation"
      : "Close test conversation";
    togglePreview.setAttribute("aria-expanded", String(!preview.hidden));
    if (!preview.hidden)
      preview.scrollIntoView({ behavior: "instant", block: "nearest" });
  });
  togglePreview.setAttribute("aria-expanded", "false");
  toolbar.append(togglePreview);
  root.append(preview);
  const beforeUnload = (event) => {
    if (JSON.stringify(bundle) !== originalBundleJson) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  const beforeNavigate = (event) => {
    const link = event.target.closest("a[href]");
    if (
      JSON.stringify(bundle) !== originalBundleJson &&
      link &&
      !link.getAttribute("href").startsWith("#") &&
      !window.confirm("You have unsaved workflow edits. Leave without saving?")
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  window.addEventListener("beforeunload", beforeUnload);
  document.addEventListener("click", beforeNavigate, true);
  notifyWhatsAppWorkflowDraftChanged();
  renderWhatsAppWorkflowMap();
  renderSelectedWhatsAppStepEditor();
  return {
    destroy() {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeNavigate, true);
      root.replaceChildren();
    },
    getBundle() {
      return structuredClone(bundle);
    },
  };
}
