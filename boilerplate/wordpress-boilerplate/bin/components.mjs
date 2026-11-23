#!/usr/bin/env node
/**
 * Validate the Agency UI component package and generate its catalogue.
 *
 *   node bin/components.mjs check [--strict]
 *   node bin/components.mjs catalog
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGE_DIR = path.join(ROOT, 'modules', 'components');
const COMPONENTS_DIR = path.join(PACKAGE_DIR, 'components');
const CATALOG_FILE = path.join(PACKAGE_DIR, 'docs', 'COMPONENT-CATALOG.md');

const CATEGORY_ORDER = ['actions', 'forms', 'navigation', 'feedback', 'content', 'commerce', 'sections', 'overlays'];
const TYPES = new Set(['string', 'boolean', 'integer', 'number', 'array', 'object']);
const FORMATS = new Set(['text', 'html', 'form', 'url', 'attr']);

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : String(text));
const red = paint('31');
const green = paint('32');
const yellow = paint('33');
const dim = paint('2');
const bold = paint('1');

function fail(message) {
  console.error(`${red('✗')} ${message}`);
  process.exitCode = 1;
}

function warn(message) {
  console.warn(`${yellow('!')} ${message}`);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`${path.relative(ROOT, file)}: ${error.message}`);
    return null;
  }
}

function kebab(value) {
  return String(value)
    .replace(/(?<!^)[A-Z]/g, '-$&')
    .replace(/[_\s]+/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '');
}

function entriesOf(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([name, entry]) => ({ name, ...entry }));
  }
  return [];
}

function defaultMatchesType(value, type) {
  if (type === 'string') return typeof value === 'string';
  if (type === 'boolean') return typeof value === 'boolean';
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  return false;
}

function loadComponents() {
  if (!fs.existsSync(COMPONENTS_DIR)) {
    fail('modules/components/components/ is missing.');
    return [];
  }

  const components = [];
  const directories = fs
    .readdirSync(COMPONENTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const directory of directories) {
    const dir = path.join(COMPONENTS_DIR, directory);
    const manifestFile = path.join(dir, 'component.json');
    if (!fs.existsSync(manifestFile)) {
      fail(`components/${directory}: missing component.json`);
      continue;
    }
    const manifest = readJson(manifestFile);
    if (!manifest) continue;
    components.push({ directory, dir, manifest });
  }

  return components;
}

function collectKnownTokens() {
  const tokens = new Set();

  const baseFile = path.join(PACKAGE_DIR, 'assets', 'base.css');
  if (fs.existsSync(baseFile)) {
    const css = fs.readFileSync(baseFile, 'utf8');
    for (const match of css.matchAll(/(--agency-ui-[a-z0-9-]+)\s*:/g)) {
      tokens.add(match[1]);
    }
  }

  const presetsFile = path.join(PACKAGE_DIR, 'tokens', 'presets.json');
  if (fs.existsSync(presetsFile)) {
    const presets = readJson(presetsFile) || {};
    for (const group of Object.values(presets)) {
      if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
      for (const values of Object.values(group)) {
        if (!values || typeof values !== 'object' || Array.isArray(values)) continue;
        for (const key of Object.keys(values)) {
          tokens.add(`--agency-ui-${kebab(key)}`);
        }
      }
    }
  }

  return tokens;
}

function checkEntry(component, scope, rawEntry, index) {
  const label = `components/${component.directory}/${scope}[${index}]`;
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    fail(`${label}: must be an object`);
    return null;
  }

  const entry = { ...rawEntry };
  if (!entry.name) {
    fail(`${label}: missing name`);
    return null;
  }
  if (!/^[a-z][a-zA-Z0-9_]*$/.test(entry.name)) {
    fail(`${label}: name "${entry.name}" must be camelCase`);
  }
  if (!TYPES.has(entry.type)) {
    fail(`${label}: unsupported type "${entry.type}"`);
  }
  if (!Object.hasOwn(entry, 'default')) {
    fail(`${label}: missing default`);
  } else if (TYPES.has(entry.type) && !defaultMatchesType(entry.default, entry.type)) {
    fail(`${label}: default does not match type ${entry.type}`);
  }
  if (entry.values) {
    if (!Array.isArray(entry.values) || entry.values.length === 0) {
      fail(`${label}: values must be a non-empty array`);
    } else if (Object.hasOwn(entry, 'default') && !entry.values.some((value) => value === entry.default)) {
      fail(`${label}: default "${entry.default}" is not in values`);
    }
  }
  if (entry.format && !FORMATS.has(entry.format)) {
    fail(`${label}: unsupported format "${entry.format}"`);
  }
  if (entry.min !== undefined && typeof entry.min !== 'number') {
    fail(`${label}: min must be a number`);
  }
  if (entry.max !== undefined && typeof entry.max !== 'number') {
    fail(`${label}: max must be a number`);
  }
  if (entry.min !== undefined && entry.max !== undefined && entry.min > entry.max) {
    fail(`${label}: min is greater than max`);
  }

  return entry;
}

function checkComponent(component, strict, knownTokens) {
  const { directory, dir, manifest } = component;
  const prefix = `components/${directory}`;

  if (manifest.id !== directory) {
    fail(`${prefix}: id "${manifest.id}" must match the directory`);
  }
  if (!/^[a-z][a-z0-9-]*$/.test(manifest.id || '')) {
    fail(`${prefix}: id must be kebab-case`);
  }
  for (const field of ['title', 'category', 'description']) {
    if (typeof manifest[field] !== 'string' || manifest[field].trim() === '') {
      fail(`${prefix}: missing ${field}`);
    }
  }
  if (!CATEGORY_ORDER.includes(manifest.category)) {
    fail(`${prefix}: category must be one of ${CATEGORY_ORDER.join(', ')}`);
  }
  if (typeof manifest.description === 'string' && manifest.description.length < 10) {
    fail(`${prefix}: description is too short`);
  }
  if (!Array.isArray(manifest.props)) {
    fail(`${prefix}: props must be an array`);
  }

  const props = (manifest.props || []).map((entry, index) => checkEntry(component, 'props', entry, index)).filter(Boolean);
  const rawSlots = entriesOf(manifest.slots);
  const slots = rawSlots.map((entry, index) => checkEntry(component, 'slots', entry, index)).filter(Boolean);

  if (!props.some((entry) => (entry.values?.length || 0) > 1 || entry.type === 'boolean' || (entry.min !== undefined && entry.max > entry.min))) {
    fail(`${prefix}: expose multiple appearance/layout choices through a consumed prop`);
  }

  const names = new Set();
  for (const entry of [...props, ...slots]) {
    if (names.has(entry.name)) {
      fail(`${prefix}: duplicate prop/slot name "${entry.name}"`);
    }
    names.add(entry.name);
  }

  const renderFile = path.join(dir, 'render.php');
  const styleFile = path.join(dir, 'style.css');
  if (!fs.existsSync(renderFile)) {
    fail(`${prefix}: missing render.php`);
  }
  if (!fs.existsSync(styleFile)) {
    fail(`${prefix}: missing style.css`);
  }

  const render = fs.existsSync(renderFile) ? fs.readFileSync(renderFile, 'utf8') : '';
  const style = fs.existsSync(styleFile) ? fs.readFileSync(styleFile, 'utf8') : '';

  if (render && /\berror_log\s*\(/.test(render)) {
    fail(`${prefix}: use agency_log(), not error_log()`);
  }
  if (style && /@apply\b/.test(style)) {
    fail(`${prefix}: style.css must be plain CSS, not Tailwind @apply`);
  }
  if (render && !render.includes('$wrapper_attributes')) {
    fail(`${prefix}: render.php must print $wrapper_attributes on the root element`);
  }
  if (style && !style.includes(`.agency-ui-${directory}`)) {
    fail(`${prefix}: style.css must style .agency-ui-${directory}`);
  }

  const localTokens = new Set();
  for (const match of style.matchAll(/(--agency-ui-[a-z0-9-]+)\s*:/g)) {
    localTokens.add(match[1]);
  }
  const unknownTokens = new Set();
  for (const match of style.matchAll(/var\((--agency-ui-[a-z0-9-]+)(\s*,)?/g)) {
    if (match[2]) {
      // An explicit fallback is a deliberate optional tuning hook.
      continue;
    }
    if (!knownTokens.has(match[1]) && !localTokens.has(match[1])) {
      unknownTokens.add(match[1]);
    }
  }
  for (const token of unknownTokens) {
    const message = `${prefix}: CSS variable ${token} is not defined in base.css, presets.json or style.css`;
    if (strict) {
      fail(message);
    } else {
      warn(message);
    }
  }

  const unused = [];
  for (const entry of props) {
    const attribute = `data-${kebab(entry.name)}`;
    const argsPattern = new RegExp(`\\$args\\[['"]${entry.name}['"]\\]`);
    const helperPattern = new RegExp(`\\$(?:text|attr|has|icon)\\(['"]${entry.name}['"]`);
    if (!style.includes(attribute) && !argsPattern.test(render) && !helperPattern.test(render)) {
      unused.push(`prop "${entry.name}"`);
    }
  }
  for (const entry of slots) {
    const direct = render.includes(`'${entry.name}'`) || render.includes(`"${entry.name}"`);
    if (!direct) {
      unused.push(`slot "${entry.name}"`);
    }
  }
  for (const item of unused) {
    const message = `${prefix}: ${item} never appears in render.php or style.css`;
    if (strict) {
      fail(message);
    } else {
      warn(message);
    }
  }

  if (!manifest.customization?.length) fail(`${prefix}: document at least one consumed customization hook`);
  for (const customization of manifest.customization || []) {
    if (!customization || !/^--[a-z0-9-]+$/.test(customization.variable || '')) {
      fail(`${prefix}: customization variable must be a CSS custom property`);
    }
    if (customization?.variable && !new RegExp('var\\(\\s*' + customization.variable + '\\s*[,)]').test(style)) {
      fail(`${prefix}: customization hook ${customization.variable} has no CSS consumer`);
    }
    if (!customization || typeof customization.affects !== 'string' || customization.affects.trim() === '') {
      fail(`${prefix}: customization entries need affects`);
    }
  }

  return {
    id: directory,
    title: manifest.title || directory,
    category: manifest.category || 'content',
    description: manifest.description || '',
    icon: manifest.icon || '',
    props,
    slots,
    customization: manifest.customization || [],
  };
}

function commandCheck(strict) {
  const loaded = loadComponents();
  const knownTokens = collectKnownTokens();
  const components = loaded.map((component) => checkComponent(component, strict, knownTokens)).filter(Boolean);

  if (components.length === 0) {
    fail('No components found.');
  }

  const propCount = components.reduce((total, component) => total + component.props.length, 0);
  const slotCount = components.reduce((total, component) => total + component.slots.length, 0);
  const variableCount = components.reduce((total, component) => total + component.customization.length, 0);

  if (!process.exitCode) {
    console.log(
      `${green('✓')} ${components.length} components, ${propCount} props, ${slotCount} slots, ${variableCount} documented variables.`
    );
  }

  const byCategory = new Map();
  for (const component of components) {
    byCategory.set(component.category, (byCategory.get(component.category) || 0) + 1);
  }
  console.log(
    dim(
      `  ${CATEGORY_ORDER.filter((category) => byCategory.has(category))
        .map((category) => `${category}: ${byCategory.get(category)}`)
        .join(' · ')}`
    )
  );

  return components;
}

function commandCatalog() {
  const components = commandCheck(false);
  if (process.exitCode) {
    return;
  }

  const lines = [
    '# Component catalogue',
    '',
    'Generated by `node bin/components.mjs catalog`. Do not edit by hand.',
    '',
    `**${components.length} components** · ${components.reduce((n, c) => n + c.props.length, 0)} props · ${components.reduce((n, c) => n + c.slots.length, 0)} slots · ${components.reduce((n, c) => n + c.customization.length, 0)} documented CSS variables.`,
    '',
    'Every component is available three ways:',
    '',
    '```php',
    "echo agency_component('button', ['variant' => 'sale', 'label' => 'Get this deal']);",
    '```',
    '',
    '```text',
    'Gutenberg → Agency UI Components → Button',
    '```',
    '',
    '```css',
    '.my-offer .agency-ui-button { --agency-ui-button-radius: 0; }',
    '```',
    '',
  ];

  for (const category of CATEGORY_ORDER) {
    const group = components.filter((component) => component.category === category);
    if (!group.length) continue;
    lines.push(`## ${category[0].toUpperCase()}${category.slice(1)}`, '');
    lines.push('| Component | Block | Props | Slots | Vars | Summary |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const component of group) {
      const props = component.props.map((prop) => `\`${prop.name}\``).join(', ') || '—';
      const slots = component.slots.map((slot) => `\`${slot.name}\``).join(', ') || '—';
      lines.push(
        `| **${component.title}** | \`agency-ui/${component.id}\` | ${props} | ${slots} | ${component.customization.length} | ${component.description.replace(/\|/g, '\\|')} |`
      );
    }
    lines.push('');
  }

  lines.push('## Variant and parameter reference', '');
  lines.push('These values come directly from the manifests. Omitted parameters use the listed default. Layout primitives use axes such as gap, alignment and columns instead of a decorative variant.', '');
  for (const component of components) {
    lines.push(`### ${component.title} (\`${component.id}\`)`, '');
    lines.push('| Parameter | Default | Allowed values / range |', '| --- | --- | --- |');
    for (const entry of [...component.props, ...component.slots.filter((slot) => slot.values)]) {
      const allowed = entry.values
        ? entry.values.map((value) => `\`${String(value).replace(/\|/g, '\\|')}\``).join(', ')
        : entry.type === 'boolean' ? '`true`, `false`'
        : `${entry.type}${entry.min !== undefined ? ` ≥ ${entry.min}` : ''}${entry.max !== undefined ? ` ≤ ${entry.max}` : ''}`;
      lines.push(`| \`${entry.name}\` | \`${JSON.stringify(entry.default).replace(/\|/g, '\\|')}\` | ${allowed} |`);
    }
    if (!component.props.length) lines.push('| — | — | Content slots and CSS variables |');
    lines.push('');
  }

  lines.push('## Tuning contract', '');
  lines.push('Global tokens live in `assets/base.css`. Settings and presets in `module.json` emit the same custom properties at `:root`.');
  lines.push('Manual scopes are available with `data-agency-ui-theme`, `data-agency-ui-density`, `data-agency-ui-radius`, `data-agency-ui-mode` and `data-agency-ui-motion`.');
  lines.push('Every block also exposes a `variables` JSON object in the editor for one-off `--agency-ui-*` overrides; the PHP helper accepts the same array.');
  lines.push('');

  fs.mkdirSync(path.dirname(CATALOG_FILE), { recursive: true });
  fs.writeFileSync(CATALOG_FILE, `${lines.join('\n')}\n`);
  console.log(`${green('✓')} Wrote ${path.relative(ROOT, CATALOG_FILE)}`);
}

const command = process.argv[2] || 'check';
const strict = process.argv.includes('--strict');

if (command === 'check') {
  commandCheck(strict);
} else if (command === 'catalog') {
  commandCatalog();
} else {
  console.error(`Unknown command "${command}". Use check or catalog.`);
  process.exit(1);
}
