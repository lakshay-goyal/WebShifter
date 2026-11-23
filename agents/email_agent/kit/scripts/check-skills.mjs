// Checks every skill folder against the Agent Skills conventions used here (blueprint §1, §7 "definition of done").
// Usage: node kit/scripts/check-skills.mjs [--json]   → exit 1 when any problem is found.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILLS = path.join(ROOT, 'skills');
const SPEC_KEYS = ['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools'];
const USED_KEYS = ['name', 'description', 'compatibility', 'metadata'];
const BODY_HEADINGS = ['Purpose', 'When to use', 'Inputs', 'Outputs', 'Procedure', 'Validation', 'Failure handling', 'Human approval', 'Definition of done', 'References'];
const HARNESS_TERMS = [/\$ARGUMENTS/, /\$\{CLAUDE_[A-Z_]+\}/, /!`[^`]+`/, /\b(WebFetch|WebSearch|TodoWrite|AskUserQuestion|apply_patch)\b/, /\b(Bash|Read|Write|Edit|Grep|Glob) tool\b/];

export function parseFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return null;
  const top = {};
  let current = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim()) continue;
    const t = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (t) { current = t[1]; top[current] = t[2] === '' ? {} : t[2].replace(/^"(.*)"$/, '$1'); continue; }
    const n = /^\s+([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (n && current && typeof top[current] === 'object') top[current][n[1]] = n[2].replace(/^"(.*)"$/, '$1');
  }
  return { data: top, body: text.slice(m[0].length) };
}

export function checkSkills() {
  const problems = [];
  const skills = [];
  const stageIds = new Set([...JSON.parse(fs.readFileSync(path.join(ROOT, 'kit', 'pipeline.json'), 'utf8')).stages.map((s) => s.id), 'orchestrator']);
  if (!fs.existsSync(SKILLS)) return { skills, problems: ['skills/ does not exist'] };
  for (const name of fs.readdirSync(SKILLS).sort()) {
    const dir = path.join(SKILLS, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    const bad = (msg) => problems.push(`${name}: ${msg}`);
    const file = path.join(dir, 'SKILL.md');
    if (!fs.existsSync(file)) { bad('SKILL.md is missing'); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split('\n').length;
    const fm = parseFrontmatter(text);
    skills.push({ name, lines, version: fm?.data?.metadata?.version ?? null });
    if (lines >= 500) bad(`SKILL.md has ${lines} lines (limit: under 500)`);
    if (!fm) { bad('no YAML frontmatter'); continue; }
    const d = fm.data;
    for (const k of Object.keys(d)) if (!USED_KEYS.includes(k)) bad(`frontmatter key "${k}" is not used in this project${SPEC_KEYS.includes(k) ? '' : ' and is not in the Agent Skills specification'}`);
    for (const k of USED_KEYS) if (!(k in d)) bad(`frontmatter key "${k}" is missing`);
    if (d.name !== name) bad(`frontmatter name "${d.name}" does not equal the folder name`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) bad('name must be 1–64 lowercase letters, digits and hyphens');
    if (typeof d.description !== 'string' || !d.description || d.description.length > 1024) bad(`description must be 1–1024 characters (found ${String(d.description ?? '').length})`);
    if (typeof d.compatibility !== 'string' || d.compatibility.length > 500) bad('compatibility must be at most 500 characters');
    const meta = typeof d.metadata === 'object' ? d.metadata : {};
    if (!/^\d+\.\d+\.\d+$/.test(meta.version ?? '')) bad('metadata.version must be a semantic version');
    if (!stageIds.has(meta.stage)) bad(`metadata.stage "${meta.stage}" is not a stage in kit/pipeline.json`);
    if (!meta['short-description'] || meta['short-description'].length > 80) bad('metadata.short-description must be 1–80 characters');
    for (const k of Object.keys(meta)) if (!['version', 'stage', 'short-description'].includes(k)) bad(`unexpected metadata key "${k}"`);
    // Body headings in the prescribed order (blueprint §1.2). Extra headings are allowed between them.
    const h2 = [...fm.body.matchAll(/^## (.+)$/gm)].map((x) => x[1].trim());
    let at = -1;
    for (const want of BODY_HEADINGS) {
      const i = h2.findIndex((h, idx) => idx > at && h.toLowerCase().startsWith(want.toLowerCase()));
      if (i === -1) bad(`body heading "${want}" is missing or out of order`); else at = i;
    }
    for (const re of HARNESS_TERMS) { const hit = re.exec(fm.body); if (hit) bad(`harness-specific term in body: ${hit[0]}`); }
    if (/(^|[\s`(])(\/Users\/|\/home\/|[A-Z]:\\)/.test(fm.body)) bad('absolute path in body; use workspace-relative paths');
    // Every reference or asset the skill names must exist.
    const named = new Set();
    for (const m of fm.body.matchAll(/`((?:references|assets)\/[^`\s]+)`/g)) named.add(path.join(dir, m[1]));
    for (const m of fm.body.matchAll(/`((?:skills|kit)\/[^`\s]+\.(?:md|json|mjs|mjml|py|yaml))`/g)) named.add(path.join(ROOT, m[1]));
    for (const abs of named) {
      const rel = path.relative(ROOT, abs);
      if (/[<>*…{}]/.test(rel)) { const parent = path.dirname(abs.split(/[<*…{]/)[0] + 'x'); if (!fs.existsSync(parent)) bad(`names ${rel} but ${path.relative(ROOT, parent)} does not exist`); continue; }
      if (!fs.existsSync(abs)) bad(`names ${rel}, which does not exist`);
    }
    for (const sub of ['references']) for (const f of fs.existsSync(path.join(dir, sub)) ? fs.readdirSync(path.join(dir, sub)) : []) {
      if (f.endsWith('.md') && !text.includes(`${sub}/${f}`)) bad(`${sub}/${f} exists but SKILL.md never says when to read it`);
    }
    const oy = path.join(dir, 'agents', 'openai.yaml');
    if (!fs.existsSync(oy)) bad('agents/openai.yaml is missing');
    else {
      const y = fs.readFileSync(oy, 'utf8');
      if (!/display_name:/.test(y) || !/short_description:/.test(y) || !/allow_implicit_invocation:\s*(true|false)/.test(y)) bad('agents/openai.yaml must set interface.display_name, interface.short_description and policy.allow_implicit_invocation');
      const implicit = /allow_implicit_invocation:\s*true/.test(y);
      const shouldBeImplicit = ['ecommerce-email-automation', 'email-quality-auditor'].includes(name);
      if (implicit !== shouldBeImplicit) bad(`agents/openai.yaml allow_implicit_invocation should be ${shouldBeImplicit} (blueprint §1.7)`);
    }
  }
  return { skills, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const res = checkSkills();
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else {
    for (const s of res.skills) console.log(`${s.name.padEnd(30)} ${String(s.lines).padStart(4)} lines  v${s.version}`);
    console.log(res.problems.length ? `\n${res.problems.length} problem(s):\n  ${res.problems.join('\n  ')}` : `\nAll ${res.skills.length} skills pass.`);
  }
  process.exitCode = res.problems.length ? 1 : 0;
}
