// Whole-workspace guarantees: every skill meets the conventions, and the toolkit contains no model-provider code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkSkills } from '../scripts/check-skills.mjs';
import { KIT } from './helpers.mjs';
import { walk } from '../lib/paths.mjs';

test('all eleven skills pass the skill checks (spec frontmatter, under 500 lines, headings, referenced files exist)', () => {
  const { skills, problems } = checkSkills();
  assert.deepEqual(problems, []);
  assert.equal(skills.length, 11);
  for (const s of skills) assert.ok(s.lines < 500, `${s.name}: ${s.lines} lines`);
});

test('every skill has an evaluation file with cases and trigger queries', () => {
  const evals = path.resolve(KIT, '..', 'evals');
  for (const { name } of checkSkills().skills) {
    const doc = JSON.parse(fs.readFileSync(path.join(evals, name, 'evals.json'), 'utf8'));
    assert.equal(doc.skill, name);
    assert.ok(doc.cases.length >= 5, `${name}: cases`);
    assert.ok(doc.trigger_queries.should_trigger.length >= 8 && doc.trigger_queries.should_not_trigger.length >= 8, `${name}: trigger queries`);
  }
});

test('toolkit sources contain no model-provider SDK or API endpoint', () => {
  const banned = /@anthropic-ai|anthropic\.com|from ['"]openai['"]|api\.openai\.com|generativelanguage\.googleapis|@google\/generative-ai|langchain|llamaindex|cohere-ai|mistralai|ollama|bedrock-runtime/i;
  const hits = [];
  for (const dir of ['commands', 'lib', 'adapters', 'workbook', 'scripts', 'migrations']) {
    for (const rel of walk(path.join(KIT, dir))) {
      if (banned.test(fs.readFileSync(path.join(KIT, dir, rel), 'utf8'))) hits.push(`${dir}/${rel}`);
    }
  }
  if (banned.test(fs.readFileSync(path.join(KIT, 'cli.mjs'), 'utf8'))) hits.push('cli.mjs');
  assert.deepEqual(hits, []);
});
