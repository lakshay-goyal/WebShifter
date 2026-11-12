// The email-template-builder skill's own files: skeletons and snippets compile strictly against the fixture theme and
// carry no design values; SKILL.md follows the blueprint (§1.1, §1.2, §3.7); the eval file covers TB-1 … TB-9.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KIT } from './helpers.mjs';
import { templateStore } from './fixtures/track-c/store.mjs';
import { themeClasses } from '../lib/template.mjs';

const WORKSPACE = path.dirname(KIT);
const SKILL = path.join(WORKSPACE, 'skills', 'email-template-builder');
const read = (...p) => fs.readFileSync(path.join(SKILL, ...p), 'utf8');
const list = (dir) => fs.readdirSync(path.join(SKILL, dir)).sort();
const lint = (s, id) => s.cli('template', 'lint', '--store', s.store, '--email', id, '--no-browser', '--json');
const DESIGN_CHECKS = ['TPL-01', 'TPL-04', 'TPL-05', 'TPL-06', 'TPL-07', 'TPL-08', 'TPL-09'];
const designFindings = (r) => r.json.findings.filter((f) => DESIGN_CHECKS.includes(f.check)).map((f) => `${f.check} ${f.location} ${f.message}`);
/** Static inspection (blueprint TB-4): comments aside, no hex colour, colour function, font name or font size. */
function assertNoDesignValues(name, mjml) {
  const body = mjml.replace(/<!--(?!\[if |<!\[endif\])[\s\S]*?-->/g, '');
  assert.ok(!/(?<![&\w/])#[0-9a-fA-F]{3,8}\b/.test(body), `${name}: hex colour`);
  assert.ok(!/\b(rgba?|hsla?)\(/.test(body), `${name}: colour function`);
  assert.ok(!/font-family\s*[:=]\s*(?!ek-theme\()/.test(body), `${name}: font name`);
  assert.ok(!/(font-size|line-height)\s*[:=]\s*(?!ek-theme\()/.test(body), `${name}: font size`);
  assert.ok(!/\s(color|background-color|container-background-color|border-color)\s*=/.test(body), `${name}: colour attribute`);
  assert.ok(!/<mj-(style|attributes|font|class)\b/.test(body), `${name}: styling block`);
}

test('tier skeletons compile strictly against the fixture theme and reference theme classes only', () => {
  const s = templateStore({ templates: false });
  assert.deepEqual(list('assets/skeletons'), ['t1.mjml', 't2.mjml', 't3.mjml', 't4.mjml']);
  const known = themeClasses(s.read('design/theme.mjml'));
  for (const n of [1, 2, 3, 4]) {
    const mjml = read('assets', 'skeletons', `t${n}.mjml`);
    assertNoDesignValues(`t${n}.mjml`, mjml);
    assert.ok(mjml.includes('<mj-include path="../../../design/theme.mjml" />'));
    for (const m of mjml.matchAll(/mj-class="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) assert.ok(known.has(c), `t${n}.mjml uses unknown class ${c}`);
    s.write(`templates/em_skeleton_t${n}/en/source.mjml`, mjml);
  }
  // These stores have no content files for the skeletons, so email.txt cannot be rendered (TPL-03); the MJML must compile.
  const b = s.cli('template', 'build', '--store', s.store, '--all', '--json');
  assert.deepEqual(b.json.built.map((e) => e.built), [true, true, true, true], b.stdout);
  assert.deepEqual(designFindings(b), []);
  for (const n of [1, 2, 3, 4]) {
    assert.deepEqual(designFindings(lint(s, `em_skeleton_t${n}`)), []);
    const html = s.read(`templates/em_skeleton_t${n}/en/email.html`);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `t${n}: exactly one h1`);
    // T1 carries the transactional footer (sender identity only; further lines are added per footer.elements);
    // T2–T4 carry the commercial footer with the postal address.
    assert.ok(html.includes(n === 1 ? '{{ store.name }}' : '{{ store.postal_address }}'), `t${n}: footer`);
  }
  // Tier shape: T1 has one image (the logo); T4 has none and no button; T2, T3 and T4 carry the commercial footer.
  const html = (n) => s.read(`templates/em_skeleton_t${n}/en/email.html`);
  assert.equal((html(1).match(/<img\b/g) ?? []).length, 1);
  assert.ok(!/<img\b/.test(html(4)) && !/ek-btn-/.test(html(4).slice(html(4).indexOf('<body'))));
  for (const n of [2, 3, 4]) assert.ok(html(n).includes('href="{{ unsubscribe_url | url }}"') && html(n).includes('href="{{ preferences_url | url }}"'));
  assert.match(html(3), /\{% for product in ARRAY limit: 2 %\}[\s\S]*mj-column-per-50/);
  assert.ok(Buffer.byteLength(html(4)) < 20 * 1024 && Buffer.byteLength(html(1)) < 40 * 1024);
  s.cleanup();
});

test('every snippet compiles strictly in its place and carries no design value', () => {
  const s = templateStore({ templates: false });
  const names = list('assets/snippets');
  for (const required of ['heading', 'paragraph', 'button', 'button-vml', 'line-items', 'product-row', 'key-value', 'code', 'divider', 'header-logo', 'header-wordmark', 'footer-commercial', 'footer-transactional', 'signature', 'preview-text', 'conditional']) {
    assert.ok(names.includes(`${required}.mjml`), `missing snippet ${required}.mjml`);
  }
  const ids = [];
  for (const name of names) {
    const mjml = read('assets', 'snippets', name);
    assertNoDesignValues(name, mjml);
    const level = /level: (column|section|head)/.exec(mjml)?.[1];
    assert.ok(level, `${name}: first comment must say level: column | section | head`);
    const frag = mjml.replace(/IMAGE_WIDTHpx/g, '200px');
    const doc = level === 'head'
      ? `<mjml lang="en" dir="ltr"><mj-head>${frag}<mj-include path="../../../design/theme.mjml" /></mj-head><mj-body><mj-section mj-class="section"><mj-column><mj-text mj-class="text"><p>x</p></mj-text></mj-column></mj-section></mj-body></mjml>`
      : `<mjml lang="en" dir="ltr"><mj-head><mj-title>T</mj-title><mj-include path="../../../design/theme.mjml" /></mj-head><mj-body>${level === 'section' ? frag : `<mj-section mj-class="section"><mj-column>${frag}</mj-column></mj-section>`}</mj-body></mjml>`;
    const id = `em_snippet_${name.replace('.mjml', '').replace(/-/g, '_')}`;
    ids.push([id, name]);
    s.write(`templates/${id}/en/source.mjml`, doc);
  }
  const b = s.cli('template', 'build', '--store', s.store, '--all', '--json');
  assert.ok(b.json.built.length === names.length && b.json.built.every((e) => e.built), JSON.stringify(designFindings(b)));
  for (const [id, name] of ids) assert.deepEqual(designFindings(lint(s, id)), [], name);
  // The VML button takes every design value from the theme at build time.
  const vml = s.read('templates/em_snippet_button_vml/en/email.html');
  assert.match(vml, /<v:roundrect[^>]*style="height:47px;v-text-anchor:middle;width:240px;" arcsize="13%" stroke="f" fillcolor="#1e3a8a">/);
  assert.ok(vml.includes("font-family:'Inter', 'Helvetica Neue', 'Helvetica', 'Arial', sans-serif;font-size:16px;font-weight:600;") && !vml.includes('ek-theme('));
  assert.match(vml, /<a class="ek-vml-btn" href="BUTTON_HREF" style="display: inline-block; background-color: #1e3a8a;/);
  // An unknown theme key is refused at build time, naming the line.
  s.write('templates/em_snippet_button_vml/en/source.mjml', s.read('templates/em_snippet_button_vml/en/source.mjml').replace('ek-theme(btn.arcsize)', 'ek-theme(btn.sparkle)'));
  const bad = s.cli('template', 'build', '--store', s.store, '--email', 'em_snippet_button_vml', '--json');
  assert.equal(bad.code, 1);
  const unknown = bad.json.findings.find((f) => f.check === 'TPL-09');
  assert.match(unknown.location, /^line \d+$/);
  assert.match(unknown.message, /btn\.sparkle/);
  // Loop and conditional snippets keep their logic outside tables.
  const loop = s.read('templates/em_snippet_line_items/en/email.html');
  assert.match(loop, /<\/table><!\[endif\]-->\s*\{% endfor %\}|<!\[endif\]-->\s*\{% endfor %\}/);
  assert.ok(!/<(table|tbody|tr)[^>]*>\s*\{%/.test(loop), 'no logic tag directly inside a table');
  s.cleanup();
});

test('SKILL.md follows the blueprint: spec frontmatter only, the standard headings in order, under 500 lines', () => {
  const md = read('SKILL.md');
  assert.ok(md.split('\n').length < 500);
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(md);
  assert.ok(fm, 'frontmatter');
  const keys = fm[1].split('\n').filter((l) => /^[a-z-]+:/.test(l)).map((l) => l.split(':')[0]);
  assert.deepEqual(keys, ['name', 'description', 'compatibility', 'metadata']);
  assert.match(fm[1], /^name: email-template-builder$/m);
  const description = /^description: (.*)$/m.exec(fm[1])[1];
  assert.ok(description.length <= 1024 && description.startsWith('Builds production-ready HTML email templates'));
  assert.ok(/^compatibility: (.*)$/m.exec(fm[1])[1].length <= 500);
  assert.match(fm[1], /metadata:\n {2}version: "1\.0\.0"\n {2}stage: templates\n {2}short-description: Build, lint and preview MJML\/HTML email templates$/);
  // The blueprint's own frontmatter for this skill, word for word.
  const blueprint = fs.readFileSync(path.join(WORKSPACE, 'docs', 'SKILLS_BLUEPRINT.md'), 'utf8');
  assert.ok(blueprint.includes(fm[1]), 'frontmatter equals blueprint §3.7');

  const h2 = [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(h2, ['Purpose', 'When to use', 'Inputs', 'Outputs', 'Procedure', 'Validation', 'Failure handling', 'Human approval', 'Definition of done', 'References']);
  // No harness-specific tools or substitutions; workspace-relative paths only.
  const body = md.slice(fm[0].length);
  for (const banned of ['$ARGUMENTS', 'allowed-tools', 'CLAUDE_', '${', 'TodoWrite', 'Bash(', 'apply_patch', '~/.', '/Users/']) assert.ok(!body.includes(banned), `SKILL.md contains ${banned}`);
  assert.ok(!/(^|[\s`(])\/(?:home|usr|tmp|var)\//.test(body), 'no absolute paths');
  for (const cmd of ['template build', 'template lint', 'template preview', 'manifest status', 'manifest record']) assert.ok(body.includes(`node kit/cli.mjs ${cmd}`), cmd);
  assert.match(body, /### Never/);

  // Every file the skill names exists, and every reference says when to read it.
  for (const ref of ['references/compatibility-rules.md', 'references/placeholder-syntax.md', 'references/motion-policy.md', 'references/tier-layouts.md']) {
    assert.ok(fs.existsSync(path.join(SKILL, ref)), ref);
    assert.match(body, new RegExp(`- \`${ref.replace(/[.]/g, '\\.')}\` — read `));
    assert.match(read(ref), /^Source: PRD §/m);
  }
  for (const m of body.matchAll(/`((?:assets\/snippets|snippets)\/[a-z-]+\.mjml|[a-z-]+\.mjml)`/g)) {
    const name = m[1].split('/').pop();
    if (/^t\d\.mjml$/.test(name) || name === 'source.mjml' || name === 'theme.mjml') continue;
    assert.ok(fs.existsSync(path.join(SKILL, 'assets', 'snippets', name)), `SKILL.md names a snippet that does not exist: ${name}`);
  }
  const yaml = read('agents', 'openai.yaml');
  assert.match(yaml, /display_name: "Email Template Builder"/);
  assert.match(yaml, /allow_implicit_invocation: false/);
});

test('reference files keep the PRD rule IDs, severities and evidence tags', () => {
  const prd = fs.readFileSync(path.join(WORKSPACE, 'docs', 'PRD.md'), 'utf8');
  const rules = read('references', 'compatibility-rules.md');
  const section = prd.slice(prd.indexOf('## 20. HTML Template Requirements'), prd.indexOf('## 21. Integration and Deployment Strategy'));
  const rows = [...section.matchAll(/^\| ([A-Z]-\d\d) \| (.+?) \| (critical|warning|info|warning \/ critical) \| (.+?) \|$/gm)];
  assert.equal(rows.length, 57, 'PRD §20 rule count');
  for (const [, id, requirement, sev, check] of rows) {
    const row = new RegExp(`^\\| ${id} \\| (.+?) \\| (critical|warning|info|warning / critical) \\| (.+?) \\| (.+) \\|$`, 'm').exec(rules);
    assert.ok(row, `${id} is missing from compatibility-rules.md`);
    assert.equal(row[2], sev, `${id} severity`);
    assert.equal(row[3], check, `${id} check type`);
    assert.ok(row[4].trim().length > 10, `${id} has a reason`);
    // Requirement text is the PRD's (the tier budgets are spelled out for S-01).
    if (id !== 'S-01') assert.equal(row[1], requirement, `${id} requirement text`);
  }
  for (const tag of ['[V][EM-8]', '[V][EM-9]', '[V][EM-11]', '[V][EM-15]', '[V][EM-17]', '[V][EM-18]', '[V][EM-19]', '[V][EM-29]', '[R]', '[U]']) assert.ok(rules.includes(tag), tag);
  assert.ok(rules.includes('SEC-7') && rules.includes('SEC-10'));
  // Every source ID a reference cites exists in the PRD's appendix.
  for (const ref of ['compatibility-rules.md', 'placeholder-syntax.md', 'motion-policy.md', 'tier-layouts.md']) {
    for (const m of read('references', ref).matchAll(/\[((?:EM|DL|SEC|KL|LG|AS|CC|CX|DT)-\d+)\]/g)) assert.ok(prd.includes(`| ${m[1]} |`), `${ref} cites ${m[1]}, which is not in PRD Appendix A`);
  }
  // Motion policy and tier table are the PRD's rows.
  const motion = read('references', 'motion-policy.md');
  for (const line of prd.slice(prd.indexOf('### 14.6 Motion and interactivity'), prd.indexOf('### 14.7 Asset handling')).split('\n').filter((l) => /^\| (Static design|Hover states|CSS fade|Animated GIF|Countdown|AMP for Email|JavaScript) /.test(l))) assert.ok(motion.includes(line), `motion policy row changed: ${line.slice(0, 40)}`);
  const tiers = read('references', 'tier-layouts.md');
  for (const line of prd.slice(prd.indexOf('### 12.4 Tier constraints'), prd.indexOf('## 13. Website and Design-System Extraction')).split('\n').filter((l) => /^\| (Layout|Header|Images|Calls to action|Motion|Promotional blocks|Compiled HTML budget|Colour use) \|/.test(l))) assert.ok(tiers.includes(line), `tier row changed: ${line.slice(0, 40)}`);
  const syntax = read('references', 'placeholder-syntax.md');
  for (const f of ['default', 'money', 'date', 'upcase', 'truncate', 'url']) assert.ok(syntax.includes(`\`${f}\``), f);
  // Class names the references teach are the ones the theme defines.
  const s = templateStore({ templates: false });
  const known = themeClasses(s.read('design/theme.mjml'));
  const table = tiers.slice(tiers.indexOf('## Theme classes'), tiers.indexOf('| Raw HTML class |'));
  for (const m of table.matchAll(/`([a-z0-9-]+)`/g)) if (!['mj-class', 'mj-section', 'mj-column', 'mj-text', 'mj-button', 'mj-image', 'mj-divider', 'mj-spacer', 'mj-table', 'mj-raw', 'src', 'alt'].includes(m[1]) && !m[1].startsWith('ek-') && !m[1].endsWith('.md')) assert.ok(known.has(m[1]), `tier-layouts.md lists class ${m[1]}, which the theme does not define`);
  for (const m of tiers.matchAll(/`(ek-[a-z-]+)`/g)) if (m[1] !== 'ek-theme' && m[1] !== 'ek-table') assert.ok(s.read('design/theme.mjml').includes(m[1].replace(/^ek-/, 'ek-')), `theme has no ${m[1]}`);
  s.cleanup();
});

test('the eval file covers TB-1 … TB-9 and has trigger queries in the §6.3 layout', () => {
  const evals = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'evals', 'email-template-builder', 'evals.json'), 'utf8'));
  assert.equal(evals.skill, 'email-template-builder');
  for (let n = 1; n <= 9; n++) assert.ok(evals.cases.some((c) => c.id.startsWith(`tb-${n}-`)), `TB-${n}`);
  for (const c of evals.cases) {
    for (const key of ['id', 'prompt', 'files', 'expected_output', 'assertions']) assert.ok(c[key] !== undefined, `${c.id}.${key}`);
    assert.ok(c.assertions.length >= 3 && c.assertions.every((a) => typeof a.type === 'string'));
    assert.ok(evals.setups[c.setup], `${c.id} names an unknown setup`);
    for (const f of c.files) assert.ok(fs.existsSync(path.join(WORKSPACE, f)), `${c.id}: fixture ${f} does not exist`);
    assert.ok(c.assertions.some((a) => a.type === 'no_files_changed_outside'), `${c.id} checks the write boundary`);
  }
  for (const setup of Object.values(evals.setups)) for (const cp of setup.copy) assert.ok(fs.existsSync(path.join(WORKSPACE, cp.from ?? cp.merge_json)), JSON.stringify(cp));
  assert.ok(evals.trigger_queries.should_trigger.length >= 10 && evals.trigger_queries.should_not_trigger.length >= 10);
  assert.equal(new Set([...evals.trigger_queries.should_trigger, ...evals.trigger_queries.should_not_trigger]).size, evals.trigger_queries.should_trigger.length + evals.trigger_queries.should_not_trigger.length);
});
