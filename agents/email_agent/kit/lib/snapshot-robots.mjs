// robots.txt handling for the snapshot (PRD §13.3 "Conduct"; RFC 9309 matching: longest rule wins, Allow wins ties).
// Only Allow/Disallow of the group that applies to this toolkit are kept; nothing else in the file is interpreted.

/**
 * @param {string} text robots.txt body
 * @param {string} token product token of this crawler (matched case-insensitively as a substring of the group's user-agent)
 * @returns {{allowed:string[], disallowed:string[], group:string|null}} rules of the most specific matching group
 */
export function parseRobots(text, token) {
  const groups = []; // { agents:[], allow:[], disallow:[] }
  let current = null, lastWasAgent = false;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const field = m[1].toLowerCase(), value = m[2].trim();
    if (field === 'user-agent') {
      if (!lastWasAgent || !current) { current = { agents: [], allow: [], disallow: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === 'allow' && value) current.allow.push(value);
    if (field === 'disallow' && value) current.disallow.push(value);
  }
  const want = String(token).toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && a && want.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  const uniq = (list) => [...new Set(list)];
  return {
    allowed: uniq(chosen.flatMap((g) => g.allow)),
    disallowed: uniq(chosen.flatMap((g) => g.disallow)),
    group: chosen.length ? (specific.length ? want : '*') : null,
  };
}

function ruleRegex(rule) {
  const anchored = rule.endsWith('$');
  const body = (anchored ? rule.slice(0, -1) : rule).split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}
const matchLength = (rule, target) => (ruleRegex(rule).test(target) ? rule.replace(/\*/g, '').length : -1);

/**
 * @param {string} pathAndQuery e.g. "/cart" or "/search?q=x"
 * @param {{allowed?:string[], disallowed?:string[]}} rules
 */
export function isPathAllowed(pathAndQuery, rules) {
  const target = pathAndQuery || '/';
  let allow = -1, disallow = -1;
  for (const r of rules?.allowed ?? []) allow = Math.max(allow, matchLength(r, target));
  for (const r of rules?.disallowed ?? []) disallow = Math.max(disallow, matchLength(r, target));
  return disallow < 0 || allow >= disallow;
}

/** Path + query of a URL, for matching. */
export function robotsTarget(url) {
  const u = new URL(url);
  return `${u.pathname}${u.search}`;
}
