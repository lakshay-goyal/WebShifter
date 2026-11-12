// Regenerates transpile-cases.json (kept as a script so the table stays readable). Run: node kit/test/fixtures/track-e/build-transpile-cases.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const variables = [
  { path: 'customer.first_name', type: 'string', required: false, fallback: 'there', source: 'customer_profile', pii: 'personal' },
  { path: 'order.number', type: 'string', required: true, source: 'event', pii: 'none' },
  { path: 'order.total_price', type: 'money', required: true, source: 'event', pii: 'none' },
  { path: 'order.placed_at', type: 'date', required: true, source: 'event', pii: 'none' },
  { path: 'order.tracking_url', type: 'url', required: false, source: 'event', pii: 'none' },
  { path: 'order.item_count', type: 'number', required: true, source: 'event', pii: 'none' },
  { path: 'order.is_gift', type: 'boolean', required: false, source: 'event', pii: 'none' },
  { path: 'cart.recovery_url', type: 'url', required: true, source: 'event', pii: 'personal' },
  { path: 'store.name', type: 'string', required: true, source: 'store', pii: 'none' },
  { path: 'promo.html', type: 'string', required: false, source: 'store', pii: 'none', trusted_html: true },
  { path: 'order.line_items', type: 'array', required: true, source: 'event', pii: 'none', items: [
    { path: 'title', type: 'string' }, { path: 'price', type: 'money' }, { path: 'image_url', type: 'url' },
    { path: 'quantity', type: 'number' }, { path: 'options', type: 'array' },
  ] },
];

const same = (s) => ({ neutral: s, 'shopify-liquid': s, 'klaviyo-django': s, handlebars: s });
const R = (construct) => ({ reject: construct });
const C = (output, contracts) => ({ output, contracts });
// Each case: input, context (default html), names (optional), expect per syntax: a string (exact output), R(construct), or C(output, contracts).
const cases = [
  { id: 'output', input: 'Order {{ order.number }}', expect: { neutral: 'Order {{ order.number }}', 'shopify-liquid': 'Order {{ order.number | escape }}', 'klaviyo-django': 'Order {{ order.number }}', handlebars: 'Order {{order.number}}' } },
  { id: 'output-plain-text', context: 'text', input: 'Order {{ order.number }}', expect: { neutral: 'Order {{ order.number }}', 'shopify-liquid': 'Order {{ order.number }}', 'klaviyo-django': 'Order {{ order.number }}', handlebars: 'Order {{order.number}}' } },
  { id: 'default', input: 'Hi {{ customer.first_name | default: "there" }},', names: { 'klaviyo-django': { 'customer.first_name': 'first_name' } },
    expect: { neutral: 'Hi {{ customer.first_name | default: "there" }},', 'shopify-liquid': 'Hi {{ customer.first_name | default: "there" | escape }},', 'klaviyo-django': "Hi {{ first_name|default:'there' }},", handlebars: 'Hi {{#if customer.first_name}}{{customer.first_name}}{{else}}there{{/if}},' } },
  { id: 'default-in-attribute', input: `<img alt="{{ order.number | default: 'Order' }}">`,
    expect: { neutral: `<img alt="{{ order.number | default: 'Order' }}">`, 'shopify-liquid': `<img alt="{{ order.number | default: 'Order' | escape }}">`, 'klaviyo-django': `<img alt="{{ order.number|default:'Order' }}">`, handlebars: '<img alt="{{#if order.number}}{{order.number}}{{else}}Order{{/if}}">' } },
  { id: 'default-literal-is-escaped-for-handlebars-html', input: '{{ store.name | default: "Tom & Co" }}',
    expect: { neutral: '{{ store.name | default: "Tom & Co" }}', 'shopify-liquid': '{{ store.name | default: "Tom & Co" | escape }}', 'klaviyo-django': "{{ store.name|default:'Tom & Co' }}", handlebars: '{{#if store.name}}{{store.name}}{{else}}Tom &amp; Co{{/if}}' } },
  { id: 'default-on-number', input: '{{ order.item_count | default: "0" }}',
    expect: { neutral: '{{ order.item_count | default: "0" }}', 'shopify-liquid': '{{ order.item_count | default: "0" | escape }}', 'klaviyo-django': R('default'), handlebars: R('default') } },
  { id: 'filter-money', input: 'Total {{ order.total_price | money }}',
    expect: { neutral: 'Total {{ order.total_price | money }}', 'shopify-liquid': 'Total {{ order.total_price | money | escape }}',
      'klaviyo-django': C('Total {{ order.total_price }}', [{ kind: 'format', format: 'money', registryPath: 'order.total_price' }]),
      handlebars: C('Total {{order.total_price}}', [{ kind: 'format', format: 'money', registryPath: 'order.total_price' }]) } },
  { id: 'filter-date', input: 'Placed {{ order.placed_at | date: "long" }}',
    expect: { neutral: 'Placed {{ order.placed_at | date: "long" }}', 'shopify-liquid': R('date'), 'klaviyo-django': R('date'),
      handlebars: C('Placed {{order.placed_at}}', [{ kind: 'format', format: 'date', arg: 'long', registryPath: 'order.placed_at' }]) } },
  { id: 'filter-upcase', input: '{{ store.name | upcase }}',
    expect: { neutral: '{{ store.name | upcase }}', 'shopify-liquid': '{{ store.name | upcase | escape }}', 'klaviyo-django': '{{ store.name|upper }}', handlebars: R('upcase') } },
  { id: 'filter-truncate', input: '{{ store.name | truncate: 20 }}',
    expect: { neutral: '{{ store.name | truncate: 20 }}', 'shopify-liquid': '{{ store.name | truncate: 20 | escape }}', 'klaviyo-django': R('truncate'), handlebars: R('truncate') } },
  { id: 'url-context', input: '<a href="{{ cart.recovery_url | url }}">Back</a>',
    expect: { neutral: '<a href="{{ cart.recovery_url | url }}">Back</a>', 'shopify-liquid': '<a href="{{ cart.recovery_url }}">Back</a>', 'klaviyo-django': '<a href="{{ cart.recovery_url }}">Back</a>', handlebars: '<a href="{{cart.recovery_url}}">Back</a>' } },
  { id: 'conditional-with-else', input: '{% if order.tracking_url %}Track{% else %}Soon{% endif %}',
    expect: { ...same('{% if order.tracking_url %}Track{% else %}Soon{% endif %}'),
      'klaviyo-django': C('{% if order.tracking_url %}Track{% else %}Soon{% endif %}', [{ kind: 'presence', registryPath: 'order.tracking_url' }]),
      handlebars: C('{{#if order.tracking_url}}Track{{else}}Soon{{/if}}', [{ kind: 'presence', registryPath: 'order.tracking_url' }]) } },
  { id: 'conditional-on-boolean', input: '{% if order.is_gift %}Gift{% endif %}',
    expect: { ...same('{% if order.is_gift %}Gift{% endif %}'), handlebars: '{{#if order.is_gift}}Gift{{/if}}' } },
  { id: 'conditional-presence-of-number', input: '{% if order.item_count %}x{% endif %}',
    expect: { ...same('{% if order.item_count %}x{% endif %}'), 'klaviyo-django': R('conditional'), handlebars: R('conditional') } },
  { id: 'comparison-number', input: '{% if order.item_count > 1 %}items{% else %}item{% endif %}',
    expect: { ...same('{% if order.item_count > 1 %}items{% else %}item{% endif %}'), handlebars: R('comparison') } },
  { id: 'comparison-string', input: '{% if order.number == "A1" %}x{% endif %}',
    expect: { ...same('{% if order.number == "A1" %}x{% endif %}'), 'klaviyo-django': "{% if order.number == 'A1' %}x{% endif %}", handlebars: R('comparison') } },
  { id: 'comparison-boolean', input: '{% if order.is_gift == true %}g{% endif %}',
    expect: { ...same('{% if order.is_gift == true %}g{% endif %}'), 'klaviyo-django': '{% if order.is_gift == True %}g{% endif %}', handlebars: R('comparison') } },
  { id: 'loop-with-limit', input: '{% for item in order.line_items limit: 5 %}<b>{{ item.title }}</b> {{ item.price | money }}{% endfor %}',
    expect: { neutral: '{% for item in order.line_items limit: 5 %}<b>{{ item.title }}</b> {{ item.price | money }}{% endfor %}',
      'shopify-liquid': '{% for item in order.line_items limit: 5 %}<b>{{ item.title | escape }}</b> {{ item.price | money | escape }}{% endfor %}',
      'klaviyo-django': C("{% for item in order.line_items|slice:':5' %}<b>{{ item.title }}</b> {{ item.price }}{% endfor %}", [{ kind: 'format', format: 'money', registryPath: 'order.line_items[].price' }]),
      handlebars: C('{{#each order.line_items}}<b>{{this.title}}</b> {{this.price}}{{/each}}', [{ kind: 'max_items', max_items: 5, registryPath: 'order.line_items' }, { kind: 'format', format: 'money', registryPath: 'order.line_items[].price' }]) } },
  { id: 'loop-item-names-are-mapped', input: '{% for item in order.line_items %}{{ item.title }}{% endfor %}',
    names: { 'shopify-liquid': { 'order.line_items': 'line_items', 'order.line_items[].title': 'product_title' }, handlebars: { 'order.line_items[].title': 'name' } },
    expect: { neutral: '{% for item in order.line_items %}{{ item.title }}{% endfor %}', 'shopify-liquid': '{% for item in line_items %}{{ item.product_title | escape }}{% endfor %}',
      'klaviyo-django': '{% for item in order.line_items %}{{ item.title }}{% endfor %}', handlebars: '{{#each order.line_items}}{{this.name}}{{/each}}' } },
  { id: 'nested-loop-inner-item', input: '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }}{% endfor %}{% endfor %}',
    expect: { neutral: '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }}{% endfor %}{% endfor %}',
      'shopify-liquid': '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name | escape }}{% endfor %}{% endfor %}',
      'klaviyo-django': '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }}{% endfor %}{% endfor %}',
      handlebars: '{{#each order.line_items}}{{#each this.options}}{{this.name}}{{/each}}{{/each}}' } },
  { id: 'nested-loop-outer-item-access', input: '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }} of {{ item.title }}{% endfor %}{% endfor %}',
    expect: { neutral: '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }} of {{ item.title }}{% endfor %}{% endfor %}',
      'shopify-liquid': '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name | escape }} of {{ item.title | escape }}{% endfor %}{% endfor %}',
      'klaviyo-django': '{% for item in order.line_items %}{% for opt in item.options %}{{ opt.name }} of {{ item.title }}{% endfor %}{% endfor %}',
      handlebars: R('nested_loop') } },
  { id: 'root-variable-inside-loop', input: '{% for item in order.line_items %}{{ store.name }}{% endfor %}',
    expect: { neutral: '{% for item in order.line_items %}{{ store.name }}{% endfor %}', 'shopify-liquid': '{% for item in order.line_items %}{{ store.name | escape }}{% endfor %}',
      'klaviyo-django': '{% for item in order.line_items %}{{ store.name }}{% endfor %}', handlebars: R('loop_scope') } },
  { id: 'trusted-html', input: '{{ promo.html }}', expect: { neutral: '{{ promo.html }}', 'shopify-liquid': '{{ promo.html }}', 'klaviyo-django': R('trusted_html'), handlebars: R('trusted_html') } },
  { id: 'undeclared-variable', input: '{{ nope.value }}', expect: { neutral: '{{ nope.value }}', 'shopify-liquid': R('undeclared'), 'klaviyo-django': R('undeclared'), handlebars: R('undeclared') } },
  { id: 'construct-outside-the-neutral-syntax', input: '{% assign x = 1 %}{{ x }}', expect: { neutral: R('syntax'), 'shopify-liquid': R('syntax'), 'klaviyo-django': R('syntax'), handlebars: R('syntax') } },
  { id: 'invalid-supplied-name', input: '{{ order.number }}', names: { 'shopify-liquid': { 'order.number': 'order number' }, 'klaviyo-django': { 'order.number': "event.extra|safe" }, handlebars: { 'order.number': '../x' } },
    expect: { neutral: '{{ order.number }}', 'shopify-liquid': R('mapping'), 'klaviyo-django': R('mapping'), handlebars: R('mapping') } },
];

// Target-syntax texts the parse check must refuse (never produced by the transpiler).
const invalid = {
  'shopify-liquid': ['{% if a %}x', '{{ a | nope }}', '{% endfor %}'],
  neutral: ['{% assign x = 1 %}', '{{ a | escape }}', '{% if a %}x'],
  'klaviyo-django': ['{% if a %}x', '{{ a|safe }}', '{% include "x" %}', '{% for i in a %}{% endif %}', '{{ a | default: "x" }}', 'x }} y', '{# hidden #}'],
  handlebars: ['{{#if a}}x', '{{{a}}}', '{{> partial}}', '{{#each a}}{{/if}}', '{{helper a b}}', '{{else}}', 'x }} y', '{{#unless a}}x{{/unless}}'],
};

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'transpile-cases.json');
fs.writeFileSync(file, JSON.stringify({ description: 'Transpiler fixture table: neutral input → exact expected output per target syntax (kit/lib/transpile.mjs). Generated by build-transpile-cases.mjs.', variables, cases, invalid }, null, 2) + '\n');
console.log(`${cases.length} cases → ${file}`);
