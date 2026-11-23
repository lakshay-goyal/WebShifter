// Facts read from a canonical workflow that more than one adapter states in its build sheet: waits, their longest
// path, the declared duration. Pure functions; not an adapter (kit/adapters/index.mjs registers adapters by name).
import { parseDuration, analyseGraph, longestWaitSeconds } from '../lib/workflow-graph.mjs';

/** Seconds → ISO 8601 duration in days, hours, minutes and seconds (86400 → "P1D"). */
export function isoSeconds(total) {
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
  return d || time ? `P${d ? `${d}D` : ''}${time ? `T${time}` : ''}` : 'PT0S';
}

/**
 * @returns {{waits:{id:string,duration:string,calendar:string,seconds:number}[], sends:string[], branches:string[],
 *   window:string|null, windowSeconds:number, longest:{label:string,duration:string,seconds:number}|null,
 *   pathSeconds:number, total:{seconds:number, text:string, basis:string}}}
 *   longest: the longest single delay the runtime performs (a wait step or the trigger's derivation window);
 *   pathSeconds: the longest total wait on any path (all waits summed when the step graph is not well formed);
 *   total: `max_duration` when declared, otherwise derivation window plus pathSeconds.
 */
export function waitFacts(workflow) {
  const steps = workflow.steps ?? [];
  const waits = steps.filter((s) => s.type === 'wait').map((s) => ({ id: s.id, duration: s.duration, calendar: s.calendar ?? 'elapsed', seconds: parseDuration(s.duration).seconds }));
  const window = workflow.trigger?.derivation?.window ?? null;
  const windowSeconds = window ? parseDuration(window).seconds : 0;
  const delays = [...waits.map((w) => ({ label: `step ${w.id}`, duration: w.duration, seconds: w.seconds })), ...(window ? [{ label: 'trigger derivation window', duration: window, seconds: windowSeconds }] : [])];
  const longest = delays.reduce((a, x) => (a === null || x.seconds > a.seconds ? x : a), null);
  let pathSeconds = waits.reduce((n, w) => n + w.seconds, 0);
  try {
    const g = analyseGraph(workflow);
    if (g.ok) pathSeconds = longestWaitSeconds(workflow, g);
  } catch { /* malformed graph: keep the sum of all waits */ }
  const declared = parseDuration(workflow.max_duration);
  const total = declared.ok
    ? { seconds: declared.seconds, text: workflow.max_duration, basis: 'max_duration' }
    : { seconds: windowSeconds + pathSeconds, text: isoSeconds(windowSeconds + pathSeconds), basis: 'derivation window plus the longest path of waits (no max_duration declared)' };
  return { waits, sends: steps.filter((s) => s.type === 'send_email').map((s) => s.id), branches: steps.filter((s) => s.type === 'branch').map((s) => s.id), window, windowSeconds, longest, pathSeconds, total };
}

/** Every `event_occurred` node inside a condition tree. */
export function eventOccurredNodes(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => eventOccurredNodes(n, acc));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'event_occurred' && v && typeof v === 'object') acc.push(v);
      else eventOccurredNodes(v, acc);
    }
  }
  return acc;
}

export const code = (v) => `\`${typeof v === 'string' ? v : JSON.stringify(v)}\``;
/** Lines nested under a build-guide list item (the guide writes each note as "  - <note>"). */
export const nested = (lines) => lines.map((l) => `    ${l}`).join('\n');
