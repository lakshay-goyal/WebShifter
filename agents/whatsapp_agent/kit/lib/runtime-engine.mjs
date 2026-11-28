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
// Runtime profile whatsapp/2 (agents/contracts/whatsapp/runtime-profile.v2.json).
// The agent simulator and the PHP engine must produce identical results; see conversation-vectors.json.
export const WHATSAPP_RUNTIME_PROFILE = "whatsapp/2";
export const WHATSAPP_RUNTIME_LIMITS = Object.freeze({
  id_length: 80,
  keyword_length: 40,
  max_auto_steps: 50,
  nodes: 200,
  languages: 20,
});
const WHATSAPP_KEYWORD_COMMANDS = ["menu", "human", "stop", "opt_in"];
export const WHATSAPP_RUNTIME_VARIABLE_KEYS = Object.freeze([
  "customer.first_name",
  "store.name",
  "order.number",
  "order.status",
  "order.fulfillment_status",
  "order.tracking_url",
]);
const WHATSAPP_LOOKUP_OUTPUT_KEYS = [
  "order.number",
  "order.status",
  "order.fulfillment_status",
  "order.tracking_url",
];
export const WHATSAPP_RUNTIME_LOOKUPS = Object.freeze({
  order_status: Object.freeze({
    outcomes: ["found", "not_found", "error", "unavailable"],
    inputs: ["order_number", "email"],
    required_inputs: ["order_number"],
    outputs: WHATSAPP_LOOKUP_OUTPUT_KEYS,
  }),
});
const WHATSAPP_WEEK_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const DEFAULT_WHATSAPP_RUNTIME_SETTINGS = Object.freeze({
  business_hours: null,
  session_timeout_minutes: 60,
  stop_confirmation: "",
  start_keywords: ["start"],
  order_lookup_enabled: false,
  store_name: "",
});
const normalizeWhatsAppCommandWord = (w) =>
  String(w ?? "")
    .trim()
    .toLowerCase();
function validateWhatsAppBundleMetadata(meta) {
  requireValidWhatsAppWorkflowCondition(
    isPlainWhatsAppWorkflowObject(meta) &&
      Object.keys(meta).every((k) =>
        [
          "tenant",
          "package_revision",
          "agent",
          "generated_at",
          "runtime_profile",
        ].includes(k),
      ) &&
      (meta.tenant === undefined ||
        (typeof meta.tenant === "string" && meta.tenant.length <= 200)) &&
      (meta.package_revision === undefined ||
        (typeof meta.package_revision === "string" &&
          /^sha256:[a-f0-9]{64}$/.test(meta.package_revision))) &&
      (meta.agent === undefined ||
        (isPlainWhatsAppWorkflowObject(meta.agent) &&
          typeof meta.agent.name === "string" &&
          meta.agent.name.length <= 80 &&
          typeof meta.agent.version === "string" &&
          meta.agent.version.length <= 40)) &&
      (meta.generated_at === undefined ||
        (typeof meta.generated_at === "string" &&
          meta.generated_at.length <= 40)) &&
      (meta.runtime_profile === undefined ||
        ["whatsapp/1", "whatsapp/2"].includes(meta.runtime_profile)),
    "Invalid bundle metadata",
  );
}
const isValidClockTime = (t) =>
  typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(t);
function isValidTimeZone(zone) {
  if (typeof zone !== "string" || !zone || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
/** Validate client-entered runtime settings; missing fields take profile defaults. */
export function normalizeWhatsAppRuntimeSettings(input = {}) {
  const s = { ...DEFAULT_WHATSAPP_RUNTIME_SETTINGS, ...(input ?? {}) };
  requireValidWhatsAppWorkflowCondition(
    s.business_hours === null ||
      (isPlainWhatsAppWorkflowObject(s.business_hours) &&
        isValidTimeZone(s.business_hours.timezone) &&
        isPlainWhatsAppWorkflowObject(s.business_hours.weekly) &&
        Object.entries(s.business_hours.weekly).every(
          ([day, ranges]) =>
            WHATSAPP_WEEK_DAYS.includes(day) &&
            Array.isArray(ranges) &&
            ranges.length <= 3 &&
            ranges.every(
              (r) =>
                Array.isArray(r) &&
                r.length === 2 &&
                isValidClockTime(r[0]) &&
                isValidClockTime(r[1]) &&
                r[0] < r[1],
            ),
        )),
    "Business hours need an IANA timezone and same-day HH:MM ranges",
  );
  requireValidWhatsAppWorkflowCondition(
    Number.isInteger(s.session_timeout_minutes) &&
      (s.session_timeout_minutes === 0 ||
        (s.session_timeout_minutes >= 5 && s.session_timeout_minutes <= 1380)),
    "Session timeout must be 0 (off) or 5–1380 minutes",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.stop_confirmation === "string" &&
      countUnicodeCharacters(s.stop_confirmation) <= 1024 &&
      !/[{}]/.test(s.stop_confirmation),
    "STOP confirmation must be plain text up to 1024 characters",
  );
  requireValidWhatsAppWorkflowCondition(
    Array.isArray(s.start_keywords) &&
      s.start_keywords.length >= 1 &&
      s.start_keywords.length <= 10 &&
      s.start_keywords.every(
        (w) =>
          typeof w === "string" &&
          w.trim() &&
          countUnicodeCharacters(w) <= WHATSAPP_RUNTIME_LIMITS.keyword_length,
      ),
    "Add 1–10 START keywords of up to 40 characters",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.order_lookup_enabled === "boolean",
    "Order lookup must be on or off",
  );
  requireValidWhatsAppWorkflowCondition(
    typeof s.store_name === "string" && countUnicodeCharacters(s.store_name) <= 100,
    "Store name must be up to 100 characters",
  );
  return {
    business_hours: s.business_hours
      ? {
          timezone: s.business_hours.timezone,
          weekly: Object.fromEntries(
            WHATSAPP_WEEK_DAYS.filter((d) => s.business_hours.weekly[d]).map(
              (d) => [d, s.business_hours.weekly[d].map((r) => [r[0], r[1]])],
            ),
          ),
        }
      : null,
    session_timeout_minutes: s.session_timeout_minutes,
    stop_confirmation: s.stop_confirmation.trim(),
    start_keywords: s.start_keywords.map((w) => w.trim()),
    order_lookup_enabled: s.order_lookup_enabled,
    store_name: s.store_name.trim(),
  };
}
/** True when `now` falls inside a configured weekly range in the business timezone. No hours means always open. */
export function isWithinWhatsAppBusinessHours(hours, now = Date.now()) {
  if (!hours) return true;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: hours.timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value]),
  );
  const day = parts.weekday.slice(0, 3).toLowerCase(),
    time = `${parts.hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}`;
  return (hours.weekly[day] ?? []).some(([a, b]) => a <= time && time < b);
}
/** Map a WhatsApp/profile locale such as hi_IN or en-GB onto a bundle language. */
export function resolveSupportedWhatsAppLocale(languages, candidate) {
  if (typeof candidate !== "string" || !candidate.trim()) return null;
  const wanted = candidate.trim().toLowerCase().replace(/-/g, "_");
  const exact = languages.find(
    (l) => l.toLowerCase().replace(/-/g, "_") === wanted,
  );
  if (exact) return exact;
  const primary = wanted.split("_")[0];
  return (
    languages.find(
      (l) => l.toLowerCase().replace(/-/g, "_").split("_")[0] === primary,
    ) ?? null
  );
}
/** Keep only a safe first name from a provider profile name. */
export function sanitizeWhatsAppCustomerFirstName(name) {
  const first = String(name ?? "")
    .trim()
    .split(/\s+/u)[0]
    .replace(/[^\p{L}\p{M}'-]/gu, "");
  return [...first].slice(0, 40).join("");
}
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
  requireValidWhatsAppWorkflowCondition(
    Object.keys(g.keywords).every((k) => WHATSAPP_KEYWORD_COMMANDS.includes(k)),
    "Global commands are menu, human, stop and optional opt_in",
  );
  for (const k of WHATSAPP_KEYWORD_COMMANDS) {
    if (k === "opt_in" && g.keywords[k] === undefined) continue;
    requireValidWhatsAppWorkflowCondition(
      Array.isArray(g.keywords[k]) &&
        g.keywords[k].length > 0 &&
        g.keywords[k].length <= 20 &&
        g.keywords[k].every(
          (w) =>
            typeof w === "string" &&
            w.trim() &&
            countUnicodeCharacters(w) <= WHATSAPP_RUNTIME_LIMITS.keyword_length,
        ),
      `Add ${k} command aliases`,
    );
    words.push(...g.keywords[k].map(normalizeWhatsAppCommandWord));
  }
  requireValidWhatsAppWorkflowCondition(
    new Set(words).size === words.length,
    "Global commands must not overlap",
  );
  if (b.meta !== undefined) validateWhatsAppBundleMetadata(b.meta);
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
          n.options.every(
            (o) =>
              isValidWhatsAppWorkflowIdentifier(o.id) &&
              (o.locale === undefined || p.languages.includes(o.locale)),
          ) &&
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
    if (n.type === "lookup" && n.lookup !== undefined) {
      const spec = WHATSAPP_RUNTIME_LOOKUPS[n.lookup];
      requireValidWhatsAppWorkflowCondition(
        spec,
        `${n.id} uses an unsupported lookup`,
      );
      for (const outcome of spec.outcomes) reference(n.outcomes?.[outcome]);
      requireValidWhatsAppWorkflowCondition(
        isPlainWhatsAppWorkflowObject(n.inputs) &&
          Object.keys(n.inputs).every((k) => spec.inputs.includes(k)) &&
          spec.required_inputs.every((k) => n.inputs[k] !== undefined) &&
          Object.values(n.inputs).every(
            (field) =>
              isValidWhatsAppWorkflowIdentifier(field) &&
              g.nodes.some(
                (x) => x.type === "input" && x.capture?.field === field,
              ),
          ),
        `${n.id} lookup inputs must name captured input fields`,
      );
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
function startWhatsAppChatbotSession(bundle, previous, context) {
  const languages = bundle.profile.languages;
  const keep =
    previous?.localeSource === "customer" &&
    languages.includes(previous.locale);
  const profileLocale = resolveSupportedWhatsAppLocale(
    languages,
    context?.locale,
  );
  return {
    node: bundle.graph.entry,
    status: "bot_active",
    locale: keep
      ? previous.locale
      : (profileLocale ?? bundle.profile.default_language),
    localeSource: keep ? "customer" : profileLocale ? "profile" : "default",
    attempts: {},
    values: {},
    vars: {},
    epoch: previous?.epoch ?? 0,
    lastCustomerAt: previous?.lastCustomerAt ?? 0,
    lastProcessedAt: previous?.lastProcessedAt ?? 0,
    assignedTo: "",
    resolution: "",
    consent: previous?.consent ?? null,
  };
}
/** Values available to runtime message variables. Captured customer input is never rendered. */
export function buildWhatsAppRuntimeVariableValues(
  bundle,
  conversation,
  settings,
  context = {},
) {
  const values = {};
  const store = settings?.store_name || bundle.profile.name || "";
  if (typeof store === "string" && store.trim()) values["store.name"] = store.trim();
  const first = sanitizeWhatsAppCustomerFirstName(context?.customer_first_name);
  if (first) values["customer.first_name"] = first;
  for (const key of WHATSAPP_LOOKUP_OUTPUT_KEYS) {
    const v = conversation?.vars?.[key];
    if (typeof v === "string" && v) values[key] = v;
  }
  return values;
}
function sanitizeWhatsAppLookupOutputs(values) {
  const result = {};
  for (const key of WHATSAPP_LOOKUP_OUTPUT_KEYS) {
    const v = values?.[key];
    if (typeof v === "string" && v.trim())
      result[key] = [...redactSensitiveWhatsAppCustomerText(v.trim())]
        .slice(0, 500)
        .join("");
  }
  return result;
}
function findWhatsAppCommand(bundle, settings, word) {
  if (!word) return null;
  const k = bundle.graph.keywords;
  if (k.stop.some((w) => normalizeWhatsAppCommandWord(w) === word)) return "stop";
  for (const command of ["menu", "human"])
    if (k[command].some((w) => normalizeWhatsAppCommandWord(w) === word))
      return command;
  if (
    [...settings.start_keywords, ...(k.opt_in ?? [])].some(
      (w) => normalizeWhatsAppCommandWord(w) === word,
    )
  )
    return "start";
  return null;
}
function matchWhatsAppMenuTextReply(bundle, node, locale, word) {
  if (!word) return null;
  if (/^\d{1,2}$/.test(word)) {
    const index = Number(word) - 1;
    return node.options[index] ?? null;
  }
  const copy = bundle.messages.find(
    (m) => m.id === node.message_id && m.locale === locale,
  );
  return (
    node.options.find(
      (o) => normalizeWhatsAppCommandWord(copy?.labels?.[o.id]) === word,
    ) ?? null
  );
}
function createWhatsAppConversationTurn(bundle, options, contact) {
  const settings = normalizeWhatsAppRuntimeSettings(options.settings);
  const g = bundle.graph;
  const t = {
    bundle,
    g,
    nodes: new Map(g.nodes.map((n) => [n.id, n])),
    settings,
    context: options.context ?? {},
    lookups: options.lookups ?? {},
    now: options.now ?? Date.now(),
    token: options.token,
    contact,
    c: null,
    prompt: 0,
    outgoing: [],
    transitions: [],
  };
  t.result = (extra = {}) => ({
    conversation: t.c,
    outgoing: t.outgoing,
    transitions: t.transitions,
    ...extra,
  });
  t.values = () =>
    buildWhatsAppRuntimeVariableValues(bundle, t.c, settings, t.context);
  t.send = (n, message, purpose) => {
    if (n.options)
      message.labels = Object.fromEntries(
        n.options.map((o) => [o.id, message.labels[o.id]]),
      );
    t.c.choiceToken = `${t.token}_${t.prompt++}`;
    t.outgoing.push({
      node: n.id,
      body: message.body,
      payload: buildWhatsAppCloudApiMessagePayload(
        message,
        t.contact,
        t.c.choiceToken,
      ),
      epoch: t.c.epoch,
      ...(purpose ? { purpose } : {}),
    });
  };
  // Follow automatic steps until the bot waits, ends, hands off or needs a lookup.
  t.run = () => {
    const c = t.c;
    for (let i = 0; i < g.max_auto_steps; i++) {
      const n = t.nodes.get(c.node);
      requireValidWhatsAppWorkflowCondition(n, "Conversation step missing");
      t.transitions.push(n.id);
      if (n.type === "decision") {
        c.node = n.outcomes.unavailable;
        continue;
      }
      if (n.type === "lookup") {
        if (n.lookup && t.lookups[n.lookup] === true) {
          const inputs = {};
          for (const [name, field] of Object.entries(n.inputs ?? {}))
            if (c.values[field]) inputs[name] = c.values[field];
          if (
            WHATSAPP_RUNTIME_LOOKUPS[n.lookup].required_inputs.some(
              (k) => !inputs[k],
            )
          ) {
            c.node = n.outcomes.error;
            continue;
          }
          c.pendingLookup = { node: n.id, lookup: n.lookup, inputs };
          return { lookup: structuredClone(c.pendingLookup) };
        }
        c.node = n.outcomes.unavailable;
        continue;
      }
      if (
        n.type === "handoff" &&
        n.id !== g.handlers.after_hours &&
        !isWithinWhatsAppBusinessHours(settings.business_hours, t.now)
      ) {
        c.node = g.handlers.after_hours;
        continue;
      }
      let message;
      try {
        message = renderWhatsAppChatbotMessage(bundle, n, c.locale, t.values());
      } catch {
        if (c.node === g.handlers.human)
          throw new Error("Human support copy cannot be rendered");
        c.node = g.handlers.human;
        continue;
      }
      t.send(n, message);
      if (n.type === "message") {
        c.node = n.next;
        continue;
      }
      if (n.type === "handoff") c.status = "waiting_for_human";
      if (n.type === "end") {
        c.status = "closed";
        c.resolution = "workflow_completed";
      }
      return {};
    }
    throw new Error("Automatic step budget exceeded");
  };
  // Route an idle session through handlers.timeout; an ending timeout path restarts at entry when `restart`.
  t.timeout = (at, restart) => {
    t.transitions.push("timeout");
    t.c.values = {};
    t.c.attempts = {};
    t.c.vars = {};
    t.c.idleHandledAt = at;
    t.c.node = g.handlers.timeout;
    const paused = t.run();
    if (!restart || paused.lookup || t.c.status !== "closed") return paused;
    const prior = t.c;
    t.c = {
      ...startWhatsAppChatbotSession(bundle, prior, t.context),
      epoch: prior.epoch,
      lastCustomerAt: prior.lastCustomerAt,
      lastProcessedAt: prior.lastProcessedAt,
      revision: prior.revision,
      idleHandledAt: at,
      locale: prior.locale,
      localeSource: prior.localeSource,
    };
    return t.run();
  };
  t.expire = () => {
    t.c.status = "closed";
    t.c.node = g.handlers.expired;
    t.c.resolution = "window_expired";
    t.transitions.push("expired", g.handlers.expired);
  };
  return t;
}
const consentEvidence = (status, event, word) => ({
  status,
  at: event.timestamp,
  source: "keyword",
  keyword: word,
});
/**
 * Advance one conversation by one customer event (or one `lookup_result` continuation).
 * Pure and deterministic: the same bundle, state, event and options give the same result.
 * When an available lookup is reached the result carries `lookup`; the caller runs the
 * platform adapter and calls again with { kind: "lookup_result", outcome, values }.
 */
export function advanceWhatsAppChatbotConversation(
  bundle,
  previous,
  event,
  options = {},
) {
  const t = createWhatsAppConversationTurn(
    bundle,
    options,
    event.contact || previous?.contact || "",
  );
  const g = t.g;
  if (event.kind === "lookup_result") {
    t.c = previous ? structuredClone(previous) : null;
    const pending = t.c?.pendingLookup;
    if (t.c) delete t.c.pendingLookup;
    if (!pending || t.c.status !== "bot_active" || pending.node !== t.c.node)
      return t.result();
    const n = t.nodes.get(pending.node);
    const outcome = ["found", "not_found", "error"].includes(event.outcome)
      ? event.outcome
      : "error";
    if (outcome === "found")
      t.c.vars = { ...t.c.vars, ...sanitizeWhatsAppLookupOutputs(event.values) };
    t.c.node = n.outcomes[outcome] ?? n.outcomes.error;
    return t.result(t.run());
  }
  const word =
    event.kind === "text" ? normalizeWhatsAppCommandWord(event.text) : "";
  const command = findWhatsAppCommand(bundle, t.settings, word);
  if (
    previous &&
    event.timestamp < previous.lastProcessedAt &&
    command !== "stop"
  )
    return {
      conversation: structuredClone(previous),
      outgoing: [],
      transitions: [],
    };
  const fresh = !previous || previous.status === "closed";
  const priorCustomerAt = previous?.lastCustomerAt ?? 0;
  t.c = fresh
    ? startWhatsAppChatbotSession(bundle, previous, t.context)
    : structuredClone(previous);
  delete t.c.pendingLookup;
  t.c.revision ??= options.revision;
  t.c.lastCustomerAt = Math.max(
    t.c.lastCustomerAt,
    priorCustomerAt,
    event.timestamp,
  );
  t.c.lastProcessedAt = Math.max(
    t.c.lastProcessedAt,
    previous?.lastProcessedAt ?? 0,
    event.timestamp,
  );
  if (command === "stop") {
    const wasSuppressed = previous?.status === "suppressed";
    const windowOpen = canSendWhatsAppCustomerServiceReply(
      { ...t.c, status: "bot_active" },
      t.now,
    );
    t.c.status = "suppressed";
    t.c.epoch++;
    t.c.resolution = "opted_out";
    t.c.node = g.handlers.stop;
    t.c.consent = consentEvidence("opted_out", event, word);
    t.transitions.push("opted_out");
    if (!wasSuppressed && windowOpen) {
      const stop = t.nodes.get(g.handlers.stop);
      let message = null;
      if (t.settings.stop_confirmation)
        message = {
          kind: "text",
          body: t.settings.stop_confirmation,
          labels: {},
        };
      else
        try {
          message = renderWhatsAppChatbotMessage(
            bundle,
            stop,
            t.c.locale,
            t.values(),
          );
        } catch {
          message = null;
        }
      if (message) t.send(stop, message, "opt_out_confirmation");
    }
    return t.result();
  }
  let resubscribed = false;
  if (t.c.status === "suppressed") {
    if (command !== "start") return t.result();
    const prior = t.c;
    t.c = {
      ...startWhatsAppChatbotSession(bundle, prior, t.context),
      lastCustomerAt: prior.lastCustomerAt,
      lastProcessedAt: prior.lastProcessedAt,
      revision: prior.revision,
    };
    resubscribed = true;
  } else if (["human_active", "waiting_for_human"].includes(t.c.status))
    return t.result();
  if (!canSendWhatsAppCustomerServiceReply(t.c, t.now)) {
    t.expire();
    return t.result();
  }
  t.c.epoch++;
  t.c.status = "bot_active";
  if (resubscribed || command === "start") {
    t.c.consent = consentEvidence("opted_in", event, word);
    t.transitions.push("opted_in");
    t.c.node = g.entry;
    return t.result(t.run());
  }
  if (
    !fresh &&
    !command &&
    t.settings.session_timeout_minutes > 0 &&
    priorCustomerAt > (t.c.idleHandledAt ?? 0) &&
    event.timestamp - priorCustomerAt >
      t.settings.session_timeout_minutes * 60_000
  )
    return t.result(t.timeout(event.timestamp, true));
  if (command) t.c.node = g.handlers[command];
  else if (fresh) t.c.node = g.entry;
  else {
    const n = t.nodes.get(t.c.node);
    let option = null;
    if (event.kind === "choice" && n.type === "menu") {
      const match = event.choice?.match(/^([^:]+):(\d+)$/);
      option =
        match && match[1] === t.c.choiceToken
          ? (n.options[Number(match[2])] ?? null)
          : null;
      if (!option) t.c.node = g.handlers.unknown;
    } else if (event.kind === "text" && n.type === "menu") {
      option = matchWhatsAppMenuTextReply(bundle, n, t.c.locale, word);
      if (!option) t.c.node = g.handlers.unknown;
    } else if (event.kind === "text" && n.type === "input") {
      const value = (event.text ?? "").trim(),
        capture = n.capture;
      const valid =
        countUnicodeCharacters(value) > 0 &&
        countUnicodeCharacters(value) <= capture.max_length &&
        (capture.validation !== "reference" || /^[a-zA-Z0-9_-]+$/.test(value));
      if (valid) {
        t.c.values[capture.field] = redactSensitiveWhatsAppCustomerText(value);
        t.c.node = n.next;
      } else {
        t.c.attempts[n.id] = (t.c.attempts[n.id] ?? 0) + 1;
        t.c.node =
          t.c.attempts[n.id] >= n.max_attempts
            ? n.outcomes.exhausted
            : n.outcomes.invalid;
      }
    } else
      t.c.node =
        g.handlers[event.kind === "unsupported" ? "unsupported" : "unknown"];
    if (option) {
      if (option.locale) {
        t.c.locale = option.locale;
        t.c.localeSource = "customer";
      }
      t.c.node = option.to;
    }
  }
  return t.result(t.run());
}
/**
 * Scheduled sweep for one bot-owned conversation. Past the 24-hour window it closes at
 * handlers.expired without sending anything; past the inactivity timeout it runs handlers.timeout.
 */
export function expireIdleWhatsAppChatbotConversation(
  bundle,
  conversation,
  options = {},
) {
  if (!conversation || conversation.status !== "bot_active")
    return { conversation, outgoing: [], transitions: [] };
  const t = createWhatsAppConversationTurn(
    bundle,
    options,
    conversation.contact || options.contact || "",
  );
  t.c = structuredClone(conversation);
  delete t.c.pendingLookup;
  if (!canSendWhatsAppCustomerServiceReply(t.c, t.now)) {
    t.expire();
    return t.result();
  }
  const minutes = t.settings.session_timeout_minutes;
  if (
    minutes === 0 ||
    t.c.lastCustomerAt <= (t.c.idleHandledAt ?? 0) ||
    t.now - t.c.lastCustomerAt <= minutes * 60_000
  )
    return { conversation, outgoing: [], transitions: [] };
  t.c.epoch++;
  return t.result(t.timeout(t.now, false));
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
            profileName: sanitizeWhatsAppCustomerFirstName(
              value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ??
                value.contacts?.find((c) => c.user_id === contact)?.profile
                  ?.name ??
                "",
            ),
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
