import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parsePlaceholders, resolvePlaceholders, lookupVariable, variablesUsed, contentStrings } from '../lib/placeholders.mjs';
import { FIXTURES } from './helpers.mjs';

test('allowed constructs parse', () => {
  const { nodes, errors } = parsePlaceholders('Hi {{ customer.first_name | default: "there" }} {{ order.total_price | money }} {{ x.url | url }} {{ a.b | truncate: 20 | upcase }} {% if order.tracking_url %}a{% else %}b{% endif %}{% if order.total >= 100 %}c{% endif %}{% for item in order.line_items limit: 5 %}{{ item.title }}{% endfor %}');
  assert.deepEqual(errors, []);
  assert.deepEqual(nodes[0].filters, [{ name: 'default', arg: 'there' }]);
  assert.deepEqual(nodes.filter((n) => n.kind === 'for')[0], { kind: 'for', item: 'item', source: 'order.line_items', limit: 5, raw: '{% for item in order.line_items limit: 5 %}', index: nodes.filter((n) => n.kind === 'for')[0].index });
  assert.equal(nodes.find((n) => n.kind === 'if' && n.op).literal, 100);
});

test('everything else is rejected', () => {
  for (const bad of ['{% assign x = 1 %}', '{% capture y %}', '{% include "a" %}', '{{ a | escape }}', '{{ a | raw }}', '{% elsif b %}', '{% unless a %}', '{{ a.b | default }}', '{{ "literal" }}', '{{ a + b }}', '{% if a and b %}', '{{ unclosed', '{{ A.B }}'])
    assert.ok(parsePlaceholders(bad).errors.length > 0, bad);
});

test('structure, loop scoping and nesting', () => {
  const ok = resolvePlaceholders(parsePlaceholders('{% for item in order.line_items %}{% if item.image_url %}{{ item.image_url | url }}{% endif %}{{ item.title }}{% endfor %}{{ order.number }}').nodes);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.refs.map((r) => r.registryPath), ['order.line_items', 'order.line_items[].image_url', 'order.line_items[].image_url', 'order.line_items[].title', 'order.number']);
  assert.equal(ok.refs[2].guarded, true);
  assert.equal(ok.refs[4].guarded, false);
  for (const bad of ['{% if a %}x', '{% endif %}', '{% if a %}{% endfor %}', '{% if a %}{% if b %}{% if c %}x{% endif %}{% endif %}{% endif %}', '{% else %}'])
    assert.ok(resolvePlaceholders(parsePlaceholders(bad).nodes).errors.length > 0, bad);
});

test('registry lookup and variables_used on the fixture', () => {
  const wf = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'package/workflows/wf_order_confirmation.workflow.json'), 'utf8'));
  assert.equal(lookupVariable(wf.variables, 'order.line_items[].title').item.type, 'string');
  assert.equal(lookupVariable(wf.variables, 'order.line_items[].nope'), null);
  assert.equal(lookupVariable(wf.variables, 'order.nope'), null);
  const content = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'package/content/em_order_confirmation_1.en.content.json'), 'utf8'));
  const used = [...new Set(contentStrings(content).flatMap((s) => variablesUsed(s.text)))].sort();
  // line_items blocks reference their source implicitly; the plain text names it explicitly here.
  assert.deepEqual(used, [...content.variables_used].sort());
});
