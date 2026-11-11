// Pure helpers over a canonical workflow document (PRD §18): durations, the step graph, conditions and the derived
// sequence summary. Shared by `validate workflows` (kit/lib/rules/workflows.mjs) and `workflow summarize`.
// Nothing here reads or writes files.

const DAY = 86400;
/** One year, the longest delay a workflow may declare (PRD §18.4). Months count as 30 days and years as 365 days. */
export const MAX_DURATION_SECONDS = 365 * DAY;

const DURATION_RE = /^(-)?P(?:(\d+)W|(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/;

/**
 * Parse an ISO 8601 duration.
 * @returns {{ok:boolean, seconds:number, negative:boolean, hasTime:boolean}} seconds is the absolute length.
 */
export function parseDuration(value) {
  const bad = { ok: false, seconds: 0, negative: false, hasTime: false };
  if (typeof value !== 'string') return bad;
  const m = DURATION_RE.exec(value);
  if (!m) return bad;
  const [, sign, w, y, mo, d, h, mi, s] = m;
  if ([w, y, mo, d, h, mi, s].every((x) => x === undefined)) return bad; // "P" or "PT"
  if (/T$/.test(value)) return bad;
  const n = (x) => Number(x ?? 0);
  const seconds = n(w) * 7 * DAY + n(y) * 365 * DAY + n(mo) * 30 * DAY + n(d) * DAY + n(h) * 3600 + n(mi) * 60 + n(s);
  return { ok: true, seconds, negative: sign === '-', hasTime: [h, mi, s].some((x) => x !== undefined) };
}

/** IDs a step can hand over to, with the JSON location of each reference. */
export function successors(step, index) {
  if (!step || typeof step !== 'object') return [];
  if (step.type === 'wait' || step.type === 'send_email') return [{ to: step.next, location: `/steps/${index}/next` }];
  if (step.type === 'branch') {
    return [
      ...(step.cases ?? []).map((c, i) => ({ to: c.next, location: `/steps/${index}/cases/${i}/next` })),
      { to: step.default, location: `/steps/${index}/default` },
    ];
  }
  return [];
}

/**
 * Structural analysis of the step graph (rule WF-02).
 * @returns {{byId:Map<string,object>, index:Map<string,number>, duplicates:string[], startMissing:boolean,
 *   dangling:{from:string,to:string,location:string}[], unreachable:string[], cycle:string[]|null, hasExit:boolean, ok:boolean}}
 *   ok: every reference resolves, every step is reachable, there is no cycle and at least one exit step exists —
 *   which together mean that every path ends in an exit step.
 */
export function analyseGraph(wf) {
  const steps = Array.isArray(wf?.steps) ? wf.steps : [];
  const byId = new Map();
  const index = new Map();
  const duplicates = [];
  steps.forEach((s, i) => {
    if (byId.has(s.id)) duplicates.push(s.id);
    else { byId.set(s.id, s); index.set(s.id, i); }
  });
  const startMissing = !byId.has(wf?.start_at);
  const dangling = [];
  steps.forEach((s, i) => {
    for (const { to, location } of successors(s, i)) if (!byId.has(to)) dangling.push({ from: s.id, to, location });
  });
  // Reachability and cycle detection by depth-first search from start_at.
  const seen = new Set();
  let cycle = null;
  const onStack = [];
  const visit = (id) => {
    if (!byId.has(id)) return;
    const at = onStack.indexOf(id);
    if (at >= 0) { cycle = cycle ?? [...onStack.slice(at), id]; return; }
    if (seen.has(id)) return;
    seen.add(id);
    onStack.push(id);
    for (const { to } of successors(byId.get(id), index.get(id))) visit(to);
    onStack.pop();
  };
  if (!startMissing) visit(wf.start_at);
  const unreachable = startMissing ? [] : [...byId.keys()].filter((id) => !seen.has(id));
  const hasExit = [...seen].some((id) => byId.get(id).type === 'exit');
  const ok = !startMissing && !dangling.length && !unreachable.length && !cycle && !duplicates.length && hasExit;
  return { byId, index, duplicates, startMissing, dangling, unreachable, cycle, hasExit, ok };
}

/**
 * Derive `sequence_summary` from `steps` (PRD §18.7). Positions follow path order: a send step's position is one more
 * than the largest number of sends that can precede it, so alternatives on different branches share a position.
 * `of` is the largest number of sends on any path through that step. Durations are deliberately not part of it.
 * Entries are ordered by position, then by the step's place in `steps`.
 * @returns {{ok:true, summary:object[]}|{ok:false, reason:string}}
 */
export function deriveSequenceSummary(wf) {
  const g = analyseGraph(wf);
  if (!g.ok) {
    const why = g.startMissing ? `start_at "${wf?.start_at}" is not a step`
      : g.duplicates.length ? `duplicate step id "${g.duplicates[0]}"`
        : g.dangling.length ? `step "${g.dangling[0].from}" points to "${g.dangling[0].to}", which does not exist`
          : g.cycle ? `steps form a cycle (${g.cycle.join(' → ')})`
            : g.unreachable.length ? `step "${g.unreachable[0]}" is unreachable` : 'no exit step is reachable';
    return { ok: false, reason: why };
  }
  const isSend = (id) => g.byId.get(id).type === 'send_email';
  const next = (id) => successors(g.byId.get(id), g.index.get(id)).map((x) => x.to);
  // after(id): most sends on any path from this step (inclusive) to an exit.
  const afterMemo = new Map();
  const after = (id) => {
    if (afterMemo.has(id)) return afterMemo.get(id);
    const v = (isSend(id) ? 1 : 0) + Math.max(0, ...next(id).map(after));
    afterMemo.set(id, v);
    return v;
  };
  // before(id): most sends on any path from start_at up to, but not including, this step.
  const before = new Map([[wf.start_at, 0]]);
  const order = [];
  const done = new Set();
  const topo = (id) => { if (done.has(id)) return; done.add(id); next(id).forEach(topo); order.push(id); };
  topo(wf.start_at);
  for (const id of order.reverse()) {
    const through = (before.get(id) ?? 0) + (isSend(id) ? 1 : 0);
    for (const n of next(id)) before.set(n, Math.max(before.get(n) ?? 0, through));
  }
  const summary = wf.steps
    .filter((s) => s.type === 'send_email')
    .map((s) => ({ step: s.id, email_id: s.email_id, position: before.get(s.id) + 1, of: before.get(s.id) + after(s.id) }))
    .sort((a, b) => a.position - b.position || g.index.get(a.step) - g.index.get(b.step));
  return { ok: true, summary };
}

/** Longest total wait, in seconds, on any path from start_at to an exit. Call only when analyseGraph(wf).ok. */
export function longestWaitSeconds(wf, g = analyseGraph(wf)) {
  const memo = new Map();
  const walk = (id) => {
    if (memo.has(id)) return memo.get(id);
    const step = g.byId.get(id);
    const own = step.type === 'wait' ? parseDuration(step.duration).seconds : 0;
    const v = own + Math.max(0, ...successors(step, g.index.get(id)).map((x) => walk(x.to)));
    memo.set(id, v);
    return v;
  };
  return walk(wf.start_at);
}

/**
 * Pairs of send steps that can follow one another with no wait in between (rule WF-10).
 * @returns {{from:string, to:string}[]}
 */
export function sendsWithoutWait(wf, g = analyseGraph(wf)) {
  const out = [];
  for (const s of wf.steps.filter((x) => x.type === 'send_email')) {
    const seen = new Set();
    const walk = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const step = g.byId.get(id);
      if (!step || step.type === 'wait' || step.type === 'exit') return;
      if (step.type === 'send_email') { out.push({ from: s.id, to: id }); return; }
      for (const { to } of successors(step, g.index.get(id))) walk(to);
    };
    walk(s.next);
  }
  return out;
}

/** Every condition in a workflow, with its JSON location. */
export function workflowConditions(wf) {
  const out = [];
  if (wf?.audience?.segment) out.push({ location: '/audience/segment', condition: wf.audience.segment });
  if (wf?.entry?.filter) out.push({ location: '/entry/filter', condition: wf.entry.filter });
  if (wf?.guard) out.push({ location: '/guard', condition: wf.guard });
  (wf?.exit_conditions ?? []).forEach((e, i) => out.push({ location: `/exit_conditions/${i}/when`, condition: e.when }));
  (wf?.steps ?? []).forEach((s, i) => {
    if (s.type === 'branch') (s.cases ?? []).forEach((c, j) => out.push({ location: `/steps/${i}/cases/${j}/when`, condition: c.when }));
  });
  return out;
}

/** Leaves (fact tests and event tests) of a condition, each with its location and whether it sits under `not` or `any`. */
export function conditionLeaves(condition, location = '', ctx = { negated: false, underAny: false }) {
  if (!condition || typeof condition !== 'object') return [];
  if (Array.isArray(condition.all)) return condition.all.flatMap((c, i) => conditionLeaves(c, `${location}/all/${i}`, ctx));
  if (Array.isArray(condition.any)) return condition.any.flatMap((c, i) => conditionLeaves(c, `${location}/any/${i}`, { ...ctx, underAny: true }));
  if (condition.not) return conditionLeaves(condition.not, `${location}/not`, { ...ctx, negated: !ctx.negated });
  if (condition.event_occurred) return [{ kind: 'event', node: condition.event_occurred, location: `${location}/event_occurred`, ...ctx }];
  if (typeof condition.fact === 'string') return [{ kind: 'fact', node: condition, location, ...ctx }];
  return [];
}

/** Number of combinators (`all`, `any`, `not`) on the deepest path of a condition. The limit is 3 (PRD §18.5). */
export function conditionDepth(condition) {
  if (!condition || typeof condition !== 'object') return 0;
  if (Array.isArray(condition.all)) return 1 + Math.max(0, ...condition.all.map(conditionDepth));
  if (Array.isArray(condition.any)) return 1 + Math.max(0, ...condition.any.map(conditionDepth));
  if (condition.not) return 1 + conditionDepth(condition.not);
  return 0;
}

/** Fact tests that must all hold for a condition to hold: the condition itself, or the members of nested `all` lists. */
export function conjuncts(condition) {
  return conditionLeaves(condition).filter((l) => l.kind === 'fact' && !l.negated && !l.underAny).map((l) => l.node);
}
