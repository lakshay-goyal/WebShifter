/** Validate chatbot graphs and deterministically resolve prompts, choices, state transitions and Meta event payloads. */
// Shared browser/server authoring contract. No network, platform SDK or runtime AI.
const idPattern = /^[a-z][a-z0-9_-]{0,79}$/;
const isValidWhatsAppWorkflowIdentifier = (x) =>
  typeof x === "string" && idPattern.test(x);
const isPlainWhatsAppWorkflowObject = (x) =>
  x && typeof x === "object" && !Array.isArray(x);
const requireValidWhatsAppWorkflowCondition = (condition, message) => {
  if (!condition) throw new Error(message);
};
const countUnicodeCharacters = (x) => [...x].length;
export function validateWhatsAppChatbotWorkflowPackage(input) {
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(input) && input.version === "1.0.0",
    "Use a WhatsApp runtime bundle version 1.0.0",
  );
  requireValidWhatsAppWorkflowCondition(
    JSON.stringify(input).length <= 2_000_000,
    "Workflow bundle exceeds 2 MB",
  );
  const b = structuredClone(input),
    p = b.profile,
    g = b.graph;
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(p) &&
      Array.isArray(p.languages) &&
      p.languages.length > 0 &&
      p.languages.length <= 20 &&
      p.languages.every(
        (x) => typeof x === "string" && /^[a-zA-Z_-]{2,20}$/.test(x),
      ) &&
      new Set(p.languages).size === p.languages.length &&
      p.languages.includes(p.default_language),
    "Choose valid workflow languages",
  );
  requireValidWhatsAppWorkflowCondition(
    Array.isArray(p.facts) &&
      p.facts.every(
        (f) =>
          isPlainWhatsAppWorkflowObject(f) &&
          isValidWhatsAppWorkflowIdentifier(f.id) &&
          typeof f.text === "string" &&
          f.text.trim() &&
          countUnicodeCharacters(f.text) <= 4000 &&
          f.status === "confirmed",
      ),
    "Runtime facts must be confirmed text",
  );
  requireValidWhatsAppWorkflowCondition(
    new Set(p.facts.map((f) => f.id)).size === p.facts.length,
    "Duplicate fact IDs",
  );
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(g) &&
      Array.isArray(g.nodes) &&
      g.nodes.length > 0 &&
      g.nodes.length <= 200,
    "Use 1–200 workflow steps",
  );
  requireValidWhatsAppWorkflowCondition(
    Number.isInteger(g.max_auto_steps) &&
      g.max_auto_steps >= 1 &&
      g.max_auto_steps <= 50,
    "Automatic step budget must be 1–50",
  );
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(g.handlers) &&
      isPlainWhatsAppWorkflowObject(g.keywords),
    "Global routing and commands are required",
  );
  const nodes = new Map();
  for (const n of g.nodes) {
    requireValidWhatsAppWorkflowCondition(
      isPlainWhatsAppWorkflowObject(n) &&
        typeof n.id === "string" &&
        idPattern.test(n.id) &&
        !nodes.has(n.id),
      "Step IDs must be unique lowercase identifiers",
    );
    nodes.set(n.id, n);
  }
  const reference = (ref) =>
    requireValidWhatsAppWorkflowCondition(
      typeof ref === "string" && nodes.has(ref),
      `Unknown step: ${ref}`,
    );
  reference(g.entry);
  for (const k of [
    "menu",
    "human",
    "stop",
    "unknown",
    "timeout",
    "expired",
    "after_hours",
    "unsupported",
  ])
    reference(g.handlers[k]);
  requireValidWhatsAppWorkflowCondition(
    nodes.get(g.handlers.human).type === "handoff" &&
      nodes.get(g.handlers.stop).type === "end",
    "Human must transfer; stop must end",
  );
  const words = [];
  for (const k of ["menu", "human", "stop"]) {
    requireValidWhatsAppWorkflowCondition(
      Array.isArray(g.keywords[k]) &&
        g.keywords[k].length > 0 &&
        g.keywords[k].every(
          (w) => typeof w === "string" && w.trim() && w.length <= 40,
        ),
      `Add ${k} command aliases`,
    );
    words.push(...g.keywords[k].map((w) => w.trim().toLowerCase()));
  }
  requireValidWhatsAppWorkflowCondition(
    new Set(words).size === words.length,
    "Global commands must not overlap",
  );
  requireValidWhatsAppWorkflowCondition(
    Array.isArray(b.messages) && b.messages.length <= 4000,
    "Message catalogue is required",
  );
  const copies = new Map();
  for (const m of b.messages) {
    requireValidWhatsAppWorkflowCondition(
      isPlainWhatsAppWorkflowObject(m) &&
        isValidWhatsAppWorkflowIdentifier(m.id) &&
        p.languages.includes(m.locale) &&
        ["text", "buttons", "list"].includes(m.kind) &&
        typeof m.body === "string" &&
        m.body.trim(),
      "Invalid message",
    );
    requireValidWhatsAppWorkflowCondition(
      !copies.has(`${m.id}:${m.locale}`),
      "Duplicate localized message",
    );
    copies.set(`${m.id}:${m.locale}`, m);
    requireValidWhatsAppWorkflowCondition(
      isPlainWhatsAppWorkflowObject(m.labels) &&
        Array.isArray(m.variables) &&
        Array.isArray(m.fact_ids),
      "Message labels, variables and fact references are required",
    );
    for (const fact of m.fact_ids)
      requireValidWhatsAppWorkflowCondition(
        p.facts.some((f) => f.id === fact),
        `Unknown fact ${fact}`,
      );
    const labels = Object.values(m.labels),
      max = m.kind === "buttons" ? 3 : m.kind === "list" ? 10 : 0;
    requireValidWhatsAppWorkflowCondition(
      labels.length <= max && (m.kind === "text" || labels.length > 0),
      "Use up to 3 buttons or 10 list options",
    );
    requireValidWhatsAppWorkflowCondition(
      new Set(labels).size === labels.length &&
        labels.every(
          (t) =>
            typeof t === "string" &&
            t.trim() &&
            countUnicodeCharacters(t) <= (m.kind === "buttons" ? 20 : 24) &&
            !t.includes("{{"),
        ),
      "Choice labels must be unique and within WhatsApp limits",
    );
    if (m.kind === "list")
      requireValidWhatsAppWorkflowCondition(
        typeof m.list_button === "string" &&
          m.list_button.trim() &&
          countUnicodeCharacters(m.list_button) <= 20,
        "List opener must be 1–20 characters",
      );
    let expanded = m.body;
    requireValidWhatsAppWorkflowCondition(
      new Set(m.variables.map((v) => v.name)).size === m.variables.length,
      "Duplicate variable",
    );
    for (const v of m.variables) {
      requireValidWhatsAppWorkflowCondition(
        isPlainWhatsAppWorkflowObject(v) &&
          /^[a-z][a-z0-9_]{0,79}$/.test(v.name) &&
          Number.isInteger(v.max_length) &&
          v.max_length >= 1 &&
          v.max_length <= 500 &&
          v.sensitive === false,
        "Variables need safe bounds and cannot contain sensitive values",
      );
      requireValidWhatsAppWorkflowCondition(
        ["fact", "runtime"].includes(v.source),
        "Unknown variable source",
      );
      if (v.source === "fact")
        requireValidWhatsAppWorkflowCondition(
          p.facts.some(
            (f) =>
              f.id === v.fact_id &&
              countUnicodeCharacters(f.text) <= v.max_length,
          ),
          "Fact variable missing or over its bound",
        );
      else
        requireValidWhatsAppWorkflowCondition(
          typeof v.runtime_key === "string" &&
            /^[a-z][a-z0-9_.]{0,99}$/.test(v.runtime_key),
          "Runtime variables need an explicit field",
        );
      const pattern = new RegExp("\\{\\{\\s*" + v.name + "\\s*\\}\\}", "g");
      requireValidWhatsAppWorkflowCondition(
        pattern.test(m.body),
        `Unused variable ${v.name}`,
      );
      expanded = expanded.replace(pattern, "x".repeat(v.max_length));
    }
    requireValidWhatsAppWorkflowCondition(
      !/[{}]/.test(expanded),
      "Undeclared or malformed variable",
    );
    requireValidWhatsAppWorkflowCondition(
      countUnicodeCharacters(expanded) <= (m.kind === "text" ? 4096 : 1024),
      "Expanded message exceeds WhatsApp limit",
    );
  }
  function listWhatsAppWorkflowStepDestinations(n) {
    return [
      ...(n.next ? [n.next] : []),
      ...(n.options ?? []).map((o) => o.to),
      ...Object.values(n.outcomes ?? {}),
    ];
  }
  for (const n of g.nodes) {
    requireValidWhatsAppWorkflowCondition(
      [
        "message",
        "menu",
        "input",
        "lookup",
        "decision",
        "handoff",
        "end",
      ].includes(n.type),
      `Unsupported step type ${n.type}`,
    );
    listWhatsAppWorkflowStepDestinations(n).forEach(reference);
    if (["message", "menu", "input", "handoff", "end"].includes(n.type))
      for (const locale of p.languages) {
        const m = copies.get(`${n.message_id}:${locale}`);
        requireValidWhatsAppWorkflowCondition(
          m,
          `Missing ${n.id} message in ${locale}`,
        );
        if (n.type === "handoff")
          requireValidWhatsAppWorkflowCondition(
            m.variables.every((v) => v.source === "fact"),
            "Human handoff copy must be literal text or confirmed company facts",
          );
        const options = (n.options ?? []).map((o) => o.id).sort();
        requireValidWhatsAppWorkflowCondition(
          JSON.stringify(options) ===
            JSON.stringify(Object.keys(m.labels).sort()),
          `${n.id} options do not match its message`,
        );
        requireValidWhatsAppWorkflowCondition(
          (n.type === "menu") === (m.kind !== "text"),
          `${n.id} has an incorrect message kind`,
        );
      }
    if (["message", "input"].includes(n.type)) reference(n.next);
    if (n.type === "menu")
      requireValidWhatsAppWorkflowCondition(
        Array.isArray(n.options) &&
          n.options.length > 0 &&
          n.options.every((o) => isValidWhatsAppWorkflowIdentifier(o.id)) &&
          new Set(n.options.map((o) => o.id)).size === n.options.length,
        "Invalid menu choices",
      );
    if (n.type === "input") {
      requireValidWhatsAppWorkflowCondition(
        isPlainWhatsAppWorkflowObject(n.capture) &&
          isValidWhatsAppWorkflowIdentifier(n.capture.field) &&
          ["reference", "short_text"].includes(n.capture.validation) &&
          Number.isInteger(n.capture.max_length) &&
          n.capture.max_length >= 1 &&
          n.capture.max_length <= 500,
        "Inputs must be bounded nonsensitive references/text",
      );
      requireValidWhatsAppWorkflowCondition(
        Number.isInteger(n.max_attempts) &&
          n.max_attempts >= 1 &&
          n.max_attempts <= 5,
        "Set a finite retry limit",
      );
      reference(n.outcomes?.invalid);
      reference(n.outcomes?.exhausted);
    }
    if (["lookup", "decision"].includes(n.type)) {
      reference(n.outcomes?.unavailable);
      if (n.type === "lookup") reference(n.outcomes?.error);
    }
    if (["handoff", "end"].includes(n.type))
      requireValidWhatsAppWorkflowCondition(
        !n.next && !n.options && !n.outcomes,
        "Terminal steps cannot have outgoing edges",
      );
  }
  const seen = new Set();
  function markReachableWhatsAppWorkflowSteps(id) {
    if (seen.has(id)) return;
    seen.add(id);
    listWhatsAppWorkflowStepDestinations(nodes.get(id)).forEach(
      markReachableWhatsAppWorkflowSteps,
    );
  }
  [g.entry, ...Object.values(g.handlers)].forEach(
    markReachableWhatsAppWorkflowSteps,
  );
  requireValidWhatsAppWorkflowCondition(
    seen.size === g.nodes.length,
    "Remove unreachable steps",
  );
  const colors = new Map();
  function rejectAutomaticWhatsAppWorkflowCycles(id) {
    const n = nodes.get(id);
    if (!["message", "lookup", "decision"].includes(n.type)) return;
    requireValidWhatsAppWorkflowCondition(
      colors.get(id) !== 1,
      "Automatic workflow cycle",
    );
    if (colors.get(id) === 2) return;
    colors.set(id, 1);
    listWhatsAppWorkflowStepDestinations(n).forEach(
      rejectAutomaticWhatsAppWorkflowCycles,
    );
    colors.set(id, 2);
  }
  g.nodes.forEach((n) => rejectAutomaticWhatsAppWorkflowCycles(n.id));
  for (const start of g.nodes) {
    const visited = new Set(),
      queue = [start.id];
    let escape = false;
    while (queue.length) {
      const id = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);
      const n = nodes.get(id);
      if (["handoff", "end"].includes(n.type)) escape = true;
      queue.push(...listWhatsAppWorkflowStepDestinations(n));
    }
    requireValidWhatsAppWorkflowCondition(
      escape,
      `${start.id} cannot reach closure or a person`,
    );
  }
  // Draft outbound templates are retained as authoring data; this runtime never sends them.
  requireValidWhatsAppWorkflowCondition(
    Array.isArray(b.templates ?? []),
    "Invalid template catalogue",
  );
  b.templates ??= [];
  return b;
}
export function redactSensitiveWhatsAppCustomerText(text) {
  return String(text ?? "")
    .slice(0, 4096)
    .replace(/\b\d{12,19}\b/g, "[redacted number]")
    .replace(
      /(password|passwd|otp|verification code|token)\s*[:=]\s*\S+/gi,
      "$1: [redacted]",
    );
}
export function canSendWhatsAppCustomerServiceReply(c, now = Date.now()) {
  return (
    !!c.lastCustomerAt &&
    c.lastCustomerAt <= now + 60_000 &&
    now - c.lastCustomerAt < 86_400_000 &&
    c.status !== "suppressed"
  );
}
export function renderWhatsAppChatbotMessage(
  bundle,
  node,
  locale,
  values = {},
) {
  const m = bundle.messages.find(
    (m) => m.id === node.message_id && m.locale === locale,
  );
  requireValidWhatsAppWorkflowCondition(m, "Message translation missing");
  const vars = new Map(m.variables.map((v) => [v.name, v]));
  const body = m.body.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, name) => {
    const v = vars.get(name);
    const value =
      v.source === "fact"
        ? bundle.profile.facts.find((f) => f.id === v.fact_id)?.text
        : values[v.runtime_key];
    requireValidWhatsAppWorkflowCondition(
      typeof value === "string" &&
        countUnicodeCharacters(value) <= v.max_length,
      `Required verified value missing: ${name}`,
    );
    return value;
  });
  return { ...m, body };
}
export function buildWhatsAppCloudApiMessagePayload(
  message,
  recipient,
  token = "",
) {
  const target = /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(recipient)
    ? { recipient }
    : { to: recipient };
  requireValidWhatsAppWorkflowCondition(
    target.recipient || /^\d{5,20}$/.test(recipient),
    "Invalid WhatsApp recipient",
  );
  const base = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    ...target,
  };
  if (message.kind === "text")
    return {
      ...base,
      type: "text",
      text: { body: message.body, preview_url: false },
    };
  const choices = Object.entries(message.labels).map(([, title], index) => ({
    id: `${token}:${index}`,
    title,
  }));
  const action =
    message.kind === "buttons"
      ? { buttons: choices.map((reply) => ({ type: "reply", reply })) }
      : { button: message.list_button, sections: [{ rows: choices }] };
  return {
    ...base,
    type: "interactive",
    interactive: {
      type: message.kind === "buttons" ? "button" : "list",
      body: { text: message.body },
      action,
    },
  };
}
export function advanceWhatsAppChatbotConversation(
  bundle,
  previous,
  event,
  { revision, token, now = Date.now() } = {},
) {
  const stopCommand =
    event.kind === "text" &&
    bundle.graph.keywords.stop.some(
      (word) =>
        word.trim().toLowerCase() === (event.text ?? "").trim().toLowerCase(),
    );
  if (previous && event.timestamp < previous.lastProcessedAt && !stopCommand) {
    return {
      conversation: structuredClone(previous),
      outgoing: [],
      transitions: [],
    };
  }
  const g = bundle.graph;
  const nodes = new Map(g.nodes.map((n) => [n.id, n]));
  const fresh = !previous || previous.status === "closed";
  const c = structuredClone(
    fresh
      ? {
          node: g.entry,
          status: "bot_active",
          locale: bundle.profile.default_language,
          attempts: {},
          values: {},
          epoch: previous?.epoch ?? 0,
          lastCustomerAt: 0,
          lastProcessedAt: 0,
          assignedTo: "",
          resolution: "",
        }
      : previous,
  );
  const outgoing = [],
    transitions = [];
  c.revision ??= revision;
  c.lastCustomerAt = Math.max(
    c.lastCustomerAt,
    previous?.lastCustomerAt ?? 0,
    event.timestamp,
  );
  c.lastProcessedAt = Math.max(
    c.lastProcessedAt,
    previous?.lastProcessedAt ?? 0,
    event.timestamp,
  );
  const word =
    event.kind === "text" ? (event.text ?? "").trim().toLowerCase() : "";
  const command = Object.entries(g.keywords).find(([, aliases]) =>
    aliases.some((w) => w.trim().toLowerCase() === word),
  )?.[0];
  if (command === "stop") {
    c.status = "suppressed";
    c.epoch++;
    c.resolution = "opted_out";
    return { conversation: c, outgoing, transitions: ["opted_out"] };
  }
  if (
    c.status === "suppressed" ||
    ["human_active", "waiting_for_human"].includes(c.status)
  )
    return { conversation: c, outgoing, transitions };
  if (!canSendWhatsAppCustomerServiceReply(c, now)) {
    c.status = "closed";
    return { conversation: c, outgoing, transitions: ["expired"] };
  }
  c.epoch++;
  c.status = "bot_active";
  if (command) c.node = g.handlers[command];
  else if (fresh) c.node = g.entry;
  else {
    const n = nodes.get(c.node);
    if (event.kind === "choice" && n.type === "menu") {
      const match = event.choice?.match(/^([^:]+):(\d+)$/);
      const index = match ? Number(match[2]) : -1;
      c.node =
        match && match[1] === c.choiceToken && n.options[index]
          ? n.options[index].to
          : g.handlers.unknown;
    } else if (event.kind === "text" && n.type === "input") {
      const value = (event.text ?? "").trim(),
        capture = n.capture;
      const valid =
        countUnicodeCharacters(value) > 0 &&
        countUnicodeCharacters(value) <= capture.max_length &&
        (capture.validation !== "reference" || /^[a-zA-Z0-9_-]+$/.test(value));
      if (valid) {
        c.values[capture.field] = redactSensitiveWhatsAppCustomerText(value);
        c.node = n.next;
      } else {
        c.attempts[n.id] = (c.attempts[n.id] ?? 0) + 1;
        c.node =
          c.attempts[n.id] >= n.max_attempts
            ? n.outcomes.exhausted
            : n.outcomes.invalid;
      }
    } else
      c.node =
        g.handlers[event.kind === "unsupported" ? "unsupported" : "unknown"];
  }
  for (let i = 0; i < g.max_auto_steps; i++) {
    const n = nodes.get(c.node);
    requireValidWhatsAppWorkflowCondition(n, "Conversation step missing");
    transitions.push(n.id);
    if (["lookup", "decision"].includes(n.type)) {
      c.node = n.outcomes.unavailable;
      continue;
    }
    let message;
    try {
      message = renderWhatsAppChatbotMessage(bundle, n, c.locale, {});
    } catch {
      if (c.node === g.handlers.human)
        throw new Error("Human support copy cannot be rendered");
      c.node = g.handlers.human;
      continue;
    }
    if (n.options)
      message.labels = Object.fromEntries(
        n.options.map((o) => [o.id, message.labels[o.id]]),
      );
    c.choiceToken = `${token}_${i}`;
    outgoing.push({
      node: n.id,
      body: message.body,
      payload: buildWhatsAppCloudApiMessagePayload(
        message,
        event.contact,
        c.choiceToken,
      ),
      epoch: c.epoch,
    });
    if (n.type === "message") {
      c.node = n.next;
      continue;
    }
    if (n.type === "handoff") c.status = "waiting_for_human";
    if (n.type === "end") {
      c.status = "closed";
      c.resolution = "workflow_completed";
    }
    return { conversation: c, outgoing, transitions };
  }
  throw new Error("Automatic step budget exceeded");
}
export function parseMetaWhatsAppWebhookEvents(
  input,
  wabaId,
  phoneId,
  now = Date.now(),
) {
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(input) &&
      input.object === "whatsapp_business_account" &&
      Array.isArray(input.entry),
    "Invalid WhatsApp webhook",
  );
  const result = [];
  for (const entry of input.entry) {
    requireValidWhatsAppWorkflowCondition(
      String(entry.id) === wabaId,
      "Webhook account mismatch",
    );
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value;
      requireValidWhatsAppWorkflowCondition(
        value?.messaging_product === "whatsapp" &&
          String(value.metadata?.phone_number_id) === phoneId,
        "Webhook phone mismatch",
      );
      for (const m of value.messages ?? []) {
        const contact =
          m.from_user_id ||
          value.contacts?.find((c) => c.wa_id === m.from)?.user_id ||
          m.from;
        requireValidWhatsAppWorkflowCondition(
          typeof contact === "string" &&
            (/^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(contact) ||
              /^\d{5,20}$/.test(contact)) &&
            typeof m.id === "string" &&
            m.id.length <= 300,
          "Invalid message identity",
        );
        const timestamp = Number(m.timestamp) * 1000;
        requireValidWhatsAppWorkflowCondition(
          Number.isSafeInteger(timestamp) &&
            timestamp > 0 &&
            timestamp <= now + 300_000,
          "Invalid message timestamp",
        );
        const choice =
          m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id;
        result.push({
          kind: "inbound",
          id: m.id,
          account: `${wabaId}:${phoneId}`,
          contact,
          phone: m.from ?? "",
          userId: m.from_user_id ?? "",
          timestamp,
          event: {
            kind: choice
              ? "choice"
              : m.type === "button"
                ? "template_reply"
                : m.type === "text"
                  ? "text"
                  : "unsupported",
            choice: typeof choice === "string" ? choice.slice(0, 200) : "",
            text: redactSensitiveWhatsAppCustomerText(
              m.text?.body ??
                m.button?.text ??
                m[m.type]?.caption ??
                `[${m.type}]`,
            ),
            metadata: {
              providerType: String(m.type || "").slice(0, 40),
              mediaId: String(m[m.type]?.id || "").slice(0, 200),
              fileName: redactSensitiveWhatsAppCustomerText(
                m[m.type]?.filename || "",
              ),
              templateButtonPayload: String(m.button?.payload || "").slice(
                0,
                200,
              ),
            },
            context: m.context?.id ?? "",
            contact,
            timestamp,
          },
        });
      }
      for (const s of value.statuses ?? []) {
        if (
          !["sent", "delivered", "read", "failed"].includes(s.status) ||
          typeof s.id !== "string"
        )
          continue;
        const timestamp = Number(s.timestamp) * 1000;
        if (!Number.isSafeInteger(timestamp)) continue;
        result.push({
          kind: "status",
          id: `${s.id}:${s.status}:${s.timestamp}`,
          providerId: s.id,
          status: s.status,
          timestamp,
          errorCode: s.errors?.[0]?.code ?? null,
        });
      }
    }
  }
  requireValidWhatsAppWorkflowCondition(
    result.length <= 1000,
    "Webhook batch is too large",
  );
  return result;
}
export function resolveWhatsAppMessageDeliveryStatus(current, incoming) {
  const ranks = {
    queued: 0,
    sending: 1,
    accepted: 2,
    sent: 3,
    failed: 3,
    delivered: 4,
    read: 5,
    held: 1,
    cancelled: 6,
  };
  if (current === "cancelled") return current;
  if (
    incoming === "failed" &&
    ["queued", "sending", "accepted", "sent"].includes(current)
  )
    return "failed";
  return (ranks[incoming] ?? -1) > (ranks[current] ?? -1) ? incoming : current;
}

// Resolve against the pinned workflow and current prompt, not webhook-supplied titles.
export function resolveAuthoritativeWhatsAppOptionSelection(
  bundle,
  previous,
  event,
) {
  if (event.kind !== "choice") return null;
  const node = bundle?.graph.nodes.find((n) => n.id === previous?.node);
  const match = event.choice?.match(/^([^:]+):(\d+)$/);
  const index = match ? Number(match[2]) : -1;
  const option = node?.type === "menu" ? node.options?.[index] : undefined;
  const accepted = !!(
    previous?.status === "bot_active" &&
    event.timestamp >= previous.lastProcessedAt &&
    match &&
    match[1] === previous.choiceToken &&
    option
  );
  const copy = bundle?.messages.find(
    (m) => m.id === node?.message_id && m.locale === previous?.locale,
  );
  return {
    wireId: event.choice || "",
    contextId: event.context || "",
    sourceNode: previous?.node || "",
    revision: previous?.revision || "",
    accepted,
    optionId: accepted ? option.id : null,
    label: accepted
      ? redactSensitiveWhatsAppCustomerText(
          copy?.labels?.[option.id] || option.id,
        )
      : "Invalid or stale selection",
    destination: accepted ? option.to : null,
  };
}
