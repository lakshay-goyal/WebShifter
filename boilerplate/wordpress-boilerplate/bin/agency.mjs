#!/usr/bin/env bun
/**
 * agency — compose a WordPress installation out of service blocks.
 *
 * Commands:
 *   list                         List every available block
 *   show <id>                    Show a block's settings and presets
 *   plan [--config <file>]       Resolve a client composition without writing files
 *   sync [--config <file>]       Generate the loader + config into wordpress/site
 *   scaffold --config <file> --out <dir> [--force]
 *                                Create a standalone client repo with only selected blocks
 *   enable <id> [--config <file>] / disable <id> [--config <file>]
 *   new-module <id>              Create a new block from modules/_template
 *   validate [--config <file>]   Validate blocks and a composition
 *   package-agents [--out <dir>] [--zip] [--tier one-time|premium] [--config <file>]
 *                                Build the installable Agency Agents plugin (default dist/)
 *   doctor                       Check the local toolchain
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  lstatSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES_DIR = join(ROOT, 'modules');
const DEFAULT_CONFIG = join(ROOT, 'agency.config.json');
const SITE_DIR = join(ROOT, 'wordpress', 'site');
const GENERATED_DIR = join(SITE_DIR, 'web', 'app', 'mu-plugins', 'agency');
const LOADER_FILE = join(SITE_DIR, 'web', 'app', 'mu-plugins', 'agency-loader.php');

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : String(text));
const bold = paint('1');
const dim = paint('2');
const red = paint('31');
const green = paint('32');
const yellow = paint('33');
const cyan = paint('36');
const magenta = paint('35');

class AgencyError extends Error {}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function log(message = '') {
  console.log(message);
}

function heading(text) {
  log(`\n${bold(text)}`);
  log(dim('─'.repeat(Math.max(12, Math.min(72, text.length + 8)))));
}

function fail(message) {
  throw new AgencyError(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(base, override) {
  if (!isPlainObject(base) || !isPlainObject(override)) return override;
  const out = { ...base };
  for (const [key, value] of Object.entries(override)) {
    out[key] = isPlainObject(value) && isPlainObject(out[key]) ? deepMerge(out[key], value) : value;
  }
  return out;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Cannot read JSON at ${relative(ROOT, file) || file}: ${error.message}`);
  }
}

function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function parseFlags(args) {
  const flags = { _: [] };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith('--')) {
      flags._.push(arg);
      continue;
    }
    const [rawKey, inlineValue] = arg.slice(2).split('=');
    const key = rawKey.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    if (inlineValue !== undefined) {
      flags[key] = inlineValue;
      continue;
    }
    const next = args[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      index += 1;
    } else {
      flags[key] = true;
    }
  }
  return flags;
}

function phpValue(value, depth = 0) {
  const pad = '  '.repeat(depth);
  const padIn = '  '.repeat(depth + 1);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (Array.isArray(value)) {
    if (value.length === 0) return 'array()';
    const items = value.map((item) => `${padIn}${phpValue(item, depth + 1)}`).join(',\n');
    return `array(\n${items},\n${pad})`;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return 'array()';
    const items = entries
      .map(([key, item]) => `${padIn}${phpValue(key, depth + 1)} => ${phpValue(item, depth + 1)}`)
      .join(',\n');
    return `array(\n${items},\n${pad})`;
  }
  return 'null';
}

function phpFile(header, value) {
  return `<?php\n${header}\n\ndeclare(strict_types=1);\n\nreturn ${phpValue(value)};\n`;
}

function humanList(items) {
  if (!items.length) return dim('none');
  return items.join(', ');
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

function loadRegistry() {
  if (!existsSync(MODULES_DIR)) fail(`No modules directory at ${MODULES_DIR}`);
  const registry = new Map();
  for (const entry of readdirSync(MODULES_DIR).sort()) {
    if (entry.startsWith('.') || entry.startsWith('_')) continue;
    const dir = join(MODULES_DIR, entry);
    if (!statSync(dir).isDirectory()) continue;
    const manifestFile = join(dir, 'module.json');
    if (!existsSync(manifestFile)) continue;
    const manifest = readJson(manifestFile);
    manifest.dir = dir;
    manifest.id = manifest.id || entry;
    if (manifest.id !== entry) {
      fail(`modules/${entry}/module.json declares id "${manifest.id}" but the directory is "${entry}". They must match.`);
    }
    manifest.type = manifest.type || 'mu-plugin';
    manifest.requires = manifest.requires || [];
    manifest.recommends = manifest.recommends || [];
    manifest.conflicts = manifest.conflicts || [];
    manifest.requiresPlugins = manifest.requiresPlugins || [];
    manifest.composer = manifest.composer || [];
    manifest.settings = manifest.settings || {};
    manifest.presets = manifest.presets || {};
    registry.set(manifest.id, manifest);
  }
  if (registry.size === 0) fail('No blocks found in modules/.');
  return registry;
}

function validateRegistry(registry) {
  const problems = [];
  for (const module of registry.values()) {
    for (const required of module.requires) {
      if (!registry.has(required)) problems.push(`${module.id}: requires unknown block "${required}"`);
    }
    // Recommendations/conflicts can name optional catalog modules omitted from
    // a selected-only client. Required dependencies must still be present.
    for (const id of [...module.recommends, ...module.conflicts]) {
      if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) problems.push(`${module.id}: invalid optional module id`);
    }
    for (const doc of module.exclusivePaths || []) {
      if (typeof doc !== 'string' || doc.startsWith('/') || doc.split('/').includes('..') || !existsSync(join(ROOT, doc))) problems.push(`${module.id}: exclusivePaths entry "${doc}" must be an existing repository-relative path`);
    }
    if (module.tier !== undefined && !AGENT_TIERS.includes(module.tier)) problems.push(`${module.id}: tier must be one of ${AGENT_TIERS.join(', ')}`);
    if (module.type !== 'config' && module.entry && !existsSync(join(module.dir, module.entry))) {
      problems.push(`${module.id}: entry file "${module.entry}" does not exist`);
    }
    for (const [key, setting] of Object.entries(module.settings)) {
      if (!setting || typeof setting.type !== 'string' || !('default' in setting)) {
        problems.push(`${module.id}.${key}: setting needs a type and default`);
        continue;
      }
      if (!['boolean', 'string', 'number', 'integer', 'array', 'object'].includes(setting.type)) {
        problems.push(`${module.id}.${key}: unsupported type "${setting.type}"`);
      }
      if (!checkType(setting.default, setting.type)) {
        problems.push(`${module.id}.${key}: default value does not match type ${setting.type}`);
      }
      if (setting.enum && !setting.enum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(setting.default))) {
        problems.push(`${module.id}.${key}: default is not in enum`);
      }
    }
    for (const [presetName, preset] of Object.entries(module.presets)) {
      if (!isPlainObject(preset.settings)) {
        problems.push(`${module.id}.${presetName}: preset must contain a settings object`);
      }
    }
    if (module.always && module.id !== 'core') {
      problems.push(`${module.id}: only core may be marked always`);
    }
  }
  if (!registry.has('core')) problems.push('The required "core" block is missing.');
  if (problems.length) fail(`Block registry is invalid:\n  - ${problems.join('\n  - ')}`);
}

function checkType(value, type) {
  switch (type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return Number.isInteger(value);
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isPlainObject(value);
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// Client config resolution
// ---------------------------------------------------------------------------

function loadConfigChain(file, seen = []) {
  const absolute = resolve(file);
  if (seen.includes(absolute)) fail(`Circular "extends" chain at ${absolute}`);
  if (!existsSync(absolute)) fail(`Config not found: ${absolute}`);
  const raw = readJson(absolute);
  if (!raw.extends) return { ...raw, __path: absolute };
  const parentPath = resolve(dirname(absolute), raw.extends);
  const parent = loadConfigChain(parentPath, [...seen, absolute]);
  return mergeConfigs(parent, raw, absolute);
}

function mergeConfigs(parent, child, absolute) {
  const modules = new Set(parent.modules || []);
  for (const id of parent.include || []) modules.add(id);
  for (const id of parent.exclude || []) modules.delete(id);
  for (const id of child.modules || []) modules.add(id);
  for (const id of child.include || []) modules.add(id);
  for (const id of child.exclude || []) modules.delete(id);

  const settings = deepMerge(parent.settings || {}, child.settings || {});
  return {
    name: child.name || parent.name,
    site: deepMerge(parent.site || {}, child.site || {}),
    modules: [...modules],
    exclude: [],
    include: [],
    presets: { ...(parent.presets || {}), ...(child.presets || {}) },
    settings,
    notes: child.notes ?? parent.notes,
    tier: child.tier ?? parent.tier,
    __path: absolute,
  };
}

// A client gets exactly one agent tier. Engine modules are tier-neutral and come in through "requires".
const AGENT_TIERS = ['engine', 'one-time', 'premium'];
const CLIENT_TIERS = ['one-time', 'premium'];

/** Fail when a composition mixes one-time and premium agent modules, or contradicts the client's declared tier. */
function assertSingleAgentTier(registry, enabled, config) {
  const byTier = { 'one-time': [], premium: [] };
  for (const id of [...enabled].sort()) {
    const tier = registry.get(id)?.tier;
    if (tier === 'one-time' || tier === 'premium') byTier[tier].push(id);
  }
  const source = relative(ROOT, config.__path);
  if (config.tier !== undefined && !CLIENT_TIERS.includes(config.tier)) {
    fail(`"tier" in ${source} must be one of: ${CLIENT_TIERS.join(', ')}.`);
  }
  if (byTier['one-time'].length && byTier.premium.length) {
    fail(`${source} mixes agent tiers: one-time (${byTier['one-time'].join(', ')}) and premium (${byTier.premium.join(', ')}). A client gets exactly one tier; keep the engine modules and one tier's modules.`);
  }
  if (config.tier) {
    const other = config.tier === 'premium' ? 'one-time' : 'premium';
    if (byTier[other].length) fail(`${source} declares tier "${config.tier}" but includes ${other} modules: ${byTier[other].join(', ')}.`);
  }
  return config.tier || (byTier.premium.length ? 'premium' : byTier['one-time'].length ? 'one-time' : null);
}

function resolveComposition(configFile) {
  const registry = loadRegistry();
  validateRegistry(registry);
  const config = loadConfigChain(configFile || DEFAULT_CONFIG);
  const enabled = new Set((config.modules || []).map(String));
  const autoAdded = [];

  for (const module of registry.values()) {
    if (module.always) enabled.add(module.id);
  }

  for (const id of enabled) {
    if (!registry.has(id)) fail(`Unknown block "${id}" in ${relative(ROOT, config.__path)}. Run "bun run agency list".`);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...enabled]) {
      const module = registry.get(id);
      for (const required of module.requires || []) {
        if (!enabled.has(required)) {
          enabled.add(required);
          autoAdded.push({ id: required, because: id });
          changed = true;
        }
      }
    }
  }

  const tier = assertSingleAgentTier(registry, enabled, config);

  for (const id of enabled) {
    const module = registry.get(id);
    for (const conflict of module.conflicts || []) {
      if (enabled.has(conflict)) {
        fail(`Block "${id}" conflicts with "${conflict}". Remove one of them from the client config.`);
      }
    }
  }

  const modules = [];
  const settingsById = {};
  for (const id of [...enabled].sort()) {
    const module = registry.get(id);
    const settings = {};
    for (const [key, definition] of Object.entries(module.settings)) {
      settings[key] = structuredClone(definition.default);
    }
    const presetName = config.presets?.[id];
    if (presetName) {
      const preset = module.presets?.[presetName];
      if (!preset) {
        fail(`Block "${id}" has no preset "${presetName}". Available: ${humanList(Object.keys(module.presets))}`);
      }
      Object.assign(settings, preset.settings || {});
    }
    const overrides = config.settings?.[id] || {};
    for (const [key, value] of Object.entries(overrides)) {
      if (!(key in module.settings)) {
        fail(`Unknown setting "${id}.${key}". Run "bun run agency show ${id}" to see valid settings.`);
      }
      settings[key] = value;
    }
    for (const [key, value] of Object.entries(settings)) {
      const definition = module.settings[key];
      if (!checkType(value, definition.type)) {
        fail(`Setting "${id}.${key}" must be ${definition.type}, received ${JSON.stringify(value)}.`);
      }
      if (definition.enum && !definition.enum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value))) {
        fail(`Setting "${id}.${key}" must be one of: ${definition.enum.join(', ')}.`);
      }
      if (typeof value === 'number') {
        if (definition.minimum !== undefined && value < definition.minimum) fail(`Setting "${id}.${key}" must be >= ${definition.minimum}.`);
        if (definition.maximum !== undefined && value > definition.maximum) fail(`Setting "${id}.${key}" must be <= ${definition.maximum}.`);
      }
    }
    modules.push({ ...module, preset: presetName || null, settingDefinitions: module.settings, settings });
    settingsById[id] = settings;
  }

  const disabled = [...registry.keys()].filter((id) => !enabled.has(id)).sort();

  return {
    name: config.name,
    site: config.site || {},
    modules,
    settings: settingsById,
    disabled,
    autoAdded,
    tier,
    config,
    configPath: config.__path,
    registry,
  };
}

function dependencySummary(composition) {
  const composer = new Map();
  const plugins = new Map();
  for (const module of composition.modules) {
    for (const pkg of module.composer || []) composer.set(pkg, module.id);
    for (const plugin of module.requiresPlugins || []) plugins.set(plugin, module.id);
  }
  return { composer: [...composer.entries()], plugins: [...plugins.entries()] };
}

// ---------------------------------------------------------------------------
// Code generation
// ---------------------------------------------------------------------------

function helpersPhp() {
  return `<?php
/**
 * Agency block runtime helpers. Generated by "bun run agency sync".
 * Do not edit: the next sync overwrites this file.
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('agency_manifest')) {
    /**
     * @return array<string, mixed>
     */
    function agency_manifest(): array
    {
        static $manifest = null;
        if ($manifest === null) {
            $manifest = require __DIR__ . '/manifest.php';
        }

        return $manifest;
    }
}

if (!function_exists('agency_module_enabled')) {
    function agency_module_enabled(string $module): bool
    {
        $manifest = agency_manifest();

        return isset($manifest['modules'][$module]);
    }
}

if (!function_exists('agency_module')) {
    /**
     * @return array<string, mixed>|null
     */
    function agency_module(string $module): ?array
    {
        return agency_manifest()['modules'][$module] ?? null;
    }
}

if (!function_exists('agency_config')) {
    /**
     * Read a value from the generated block configuration.
     *
     * agency_config('security')            -> all settings for the block
     * agency_config('security', 'headers') -> one setting
     */
    function agency_config(string $module, ?string $key = null, mixed $default = null): mixed
    {
        static $config = null;
        if ($config === null) {
            $config = require __DIR__ . '/config.php';
        }

        if (!array_key_exists($module, $config)) {
            return $default;
        }
        $values = $config[$module];
        if (class_exists('Agency\\Core\\ClientSettings')) {
            $values = \\Agency\\Core\\ClientSettings::values($module, $values);
        }
        if ($key === null || $key === '') {
            return $values;
        }

        return array_key_exists($key, $values) ? $values[$key] : $default;
    }
}

if (!function_exists('agency_env')) {
    /**
     * Environment override for a block setting. AGENCY_<MODULE>_<KEY>.
     */
    function agency_env(string $module, string $key, mixed $default = null): mixed
    {
        $name = 'AGENCY_' . strtoupper(str_replace('-', '_', $module)) . '_' . strtoupper($key);
        $value = getenv($name);
        if ($value === false || $value === '') {
            return $default;
        }

        return match (strtolower((string) $value)) {
            'true', '1', 'yes', 'on' => true,
            'false', '0', 'no', 'off' => false,
            default => $value,
        };
    }
}

if (!function_exists('agency_setting')) {
    /**
     * Block setting with environment override support.
     */
    function agency_setting(string $module, string $key, mixed $default = null): mixed
    {
        $value = agency_config($module, $key, $default);
        if (class_exists('Agency\\Core\\ClientSettings') && \\Agency\\Core\\ClientSettings::hasOverride($module, $key)) return $value;
        return agency_env($module, $key, $value);
    }
}

if (!function_exists('agency_log')) {
    function agency_log(string $channel, string $message, array $context = []): void
    {
        if (defined('WP_DEBUG') && WP_DEBUG) {
            $suffix = $context === [] ? '' : ' ' . wp_json_encode($context);
            error_log(sprintf('[agency:%s] %s%s', $channel, $message, $suffix));
        }

        do_action('agency_log', $channel, $message, $context);
    }
}

if (!function_exists('agency_json')) {
    /**
     * @param array<string, mixed> $payload
     */
    function agency_json(array $payload, int $status = 200): WP_REST_Response
    {
        return new WP_REST_Response($payload, $status);
    }
}

if (!function_exists('agency_client_ip')) {
    function agency_client_ip(): string
    {
        $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash((string) $_SERVER['REMOTE_ADDR'])) : '';

        return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '0.0.0.0';
    }
}

if (!function_exists('agency_rate_limit')) {
    /**
     * Simple transient-backed fixed-window limiter.
     */
    function agency_rate_limit(string $bucket, int $limit, int $windowSeconds): bool
    {
        $key = 'agency_rl_' . md5($bucket . '|' . agency_client_ip());
        $count = (int) get_transient($key);
        if ($count >= $limit) {
            return false;
        }
        set_transient($key, $count + 1, $windowSeconds);

        return true;
    }
}

if (!function_exists('agency_normalize_slug')) {
    function agency_normalize_slug(string $value): string
    {
        return sanitize_key(str_replace('_', '-', $value));
    }
}
`;
}

function loaderPhp(composition) {
  const version = new Date().toISOString();
  return `<?php
/**
 * Plugin Name: Agency Block Loader
 * Description: Loads the service blocks selected for this client. Generated by bun run agency sync.
 * Version: ${version}
 * Author: Agency
 *
 * This file is generated. Edit modules/ and agency.config.json instead.
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

$agency_helpers = __DIR__ . '/agency/helpers.php';
if (is_file($agency_helpers)) {
    require_once $agency_helpers;
}

$agency_manifest_file = __DIR__ . '/agency/manifest.php';
if (!is_file($agency_manifest_file)) {
    return;
}

$GLOBALS['agency_manifest'] = require $agency_manifest_file;
$GLOBALS['agency_runtime_config'] = require __DIR__ . '/agency/config.php';

// During core installation the WordPress tables do not exist yet. Loading
// service blocks here would produce avoidable database errors.
if (defined('WP_INSTALLING') && WP_INSTALLING) {
    return;
}

// Persisted settings must be available before any module's boot-time switch.
require_once __DIR__ . '/agency/modules/core/ClientSettings.php';

foreach ($GLOBALS['agency_manifest']['modules'] as $agency_id => $agency_module) {
    // Standard plugin blocks are copied to web/app/plugins and activated by
    // WP-CLI; they must not be required twice by this loader.
    if ($agency_module['type'] !== 'mu-plugin') {
        continue;
    }

    $agency_file = __DIR__ . '/agency/modules/' . $agency_id . '/' . $agency_module['entry'];
    if (is_file($agency_file)) {
        require_once $agency_file;
    } else {
        error_log(sprintf('[agency] Block %s is enabled but %s is missing.', $agency_id, $agency_file));
    }
}

unset($agency_helpers, $agency_manifest_file, $agency_id, $agency_module, $agency_file);

do_action('agency_blocks_loaded', $GLOBALS['agency_manifest']);
`;
}

function manifestPhp(composition) {
  const modules = {};
  for (const module of composition.modules) {
    modules[module.id] = {
      id: module.id,
      name: module.name,
      version: module.version,
      category: module.category,
      type: module.type,
      entry: module.entry || '',
      preset: module.preset,
      tags: module.tags || [],
      requiresPlugins: module.requiresPlugins || [],
      settings: Object.fromEntries(Object.entries(module.settingDefinitions || {}).filter(([, field]) => !field.sensitive)),
    };
  }
  return phpFile('/** Generated block manifest. Do not edit. */', {
    generated_at: new Date().toISOString(),
    generator: 'agency-wordpress-blocks',
    name: composition.name,
    site: composition.site,
    modules,
    disabled: composition.disabled,
  });
}

function configPhp(composition) {
  return phpFile('/** Generated block configuration. Do not edit. */', composition.settings);
}

function readmeGenerated(composition) {
  const rows = composition.modules
    .map((module) => `| \`${module.id}\` | ${module.name} | ${module.version} | ${module.category} |`)
    .join('\n');
  return `# Generated WordPress composition

Client: **${composition.name}**

This directory is generated by \`bun run agency sync\`. Do not edit it by hand.

| Block | Name | Version | Category |
| --- | --- | --- | --- |
${rows}

Settings for each block are in \`config.php\`. Runtime helpers are in \`helpers.php\`.
`;
}

function copyModule(module, destination, link) {
  if (link) {
    const target = relative(dirname(destination), module.dir);
    symlinkSync(target, destination, 'dir');
    return;
  }
  cpSync(module.dir, destination, {
    recursive: true,
    filter: (source) => {
      const name = source.split('/').pop();
      return isCleanScaffoldPath(module.dir, source) && !['module.json', 'README.md'].includes(name);
    },
  });
}

function syncProject(projectRoot, composition, options = {}) {
  const siteDir = join(projectRoot, 'wordpress', 'site');
  const appDir = join(siteDir, 'web', 'app', 'mu-plugins');
  const agencyDir = join(appDir, 'agency');
  if (!existsSync(join(siteDir, 'composer.json'))) {
    fail(`No WordPress application at ${relative(ROOT, siteDir)}. Expected composer.json.`);
  }

  rmSync(agencyDir, { recursive: true, force: true });
  mkdirSync(join(agencyDir, 'modules'), { recursive: true });

  const pluginModules = [];
  for (const module of composition.modules) {
    if (module.type === 'mu-plugin') {
      copyModule(module, join(agencyDir, 'modules', module.id), Boolean(options.link));
    } else if (module.type === 'plugin') {
      const pluginDir = join(siteDir, 'web', 'app', 'plugins', module.id);
      rmSync(pluginDir, { recursive: true, force: true });
      copyModule(module, pluginDir, Boolean(options.link));
      pluginModules.push(module);
    }
  }

  writeFileSync(join(agencyDir, 'helpers.php'), helpersPhp());
  writeFileSync(join(agencyDir, 'manifest.php'), manifestPhp(composition));
  writeFileSync(join(agencyDir, 'config.php'), configPhp(composition));
  writeFileSync(join(agencyDir, 'README.md'), readmeGenerated(composition));
  writeFileSync(join(appDir, 'agency-loader.php'), loaderPhp(composition));

  const generated = {
    generatedAt: new Date().toISOString(),
    name: composition.name,
    site: composition.site,
    modules: composition.modules.map((module) => ({
      id: module.id,
      type: module.type,
      version: module.version,
      preset: module.preset,
      settings: composition.settings[module.id],
    })),
    disabled: composition.disabled,
    dependencies: dependencySummary(composition),
  };
  writeJson(join(siteDir, 'agency.generated.json'), generated);

  const envLines = [];
  for (const module of composition.modules) {
    for (const [key, definition] of Object.entries(module.settingDefinitions || {})) {
      if (!definition.env) continue;
      const envName = definition.env.startsWith('AGENCY_')
        ? definition.env
        : `AGENCY_${module.id.toUpperCase().replace(/-/g, '_')}_${key.toUpperCase()}`;
      const value = definition.sensitive ? '' : composition.settings[module.id][key];
      envLines.push(`# ${module.id}.${key} — ${definition.label}`);
      envLines.push(`${envName}=${Array.isArray(value) || isPlainObject(value) ? JSON.stringify(value) : value}`);
    }
  }
  if (envLines.length) {
    writeFileSync(join(siteDir, 'agency-env.example'), `${envLines.join('\n')}\n`);
  }

  return { siteDir, agencyDir, pluginModules };
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function cmdList(flags) {
  const registry = loadRegistry();
  validateRegistry(registry);
  const base = resolveComposition(flags.config || DEFAULT_CONFIG);
  const enabled = new Set(base.modules.map((module) => module.id));

  heading('Available service blocks');
  const byCategory = new Map();
  for (const module of [...registry.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!byCategory.has(module.category)) byCategory.set(module.category, []);
    byCategory.get(module.category).push(module);
  }

  for (const [category, modules] of [...byCategory.entries()].sort()) {
    log(`\n${magenta(category)}`);
    for (const module of modules) {
      const marker = module.always ? green('always') : enabled.has(module.id) ? cyan('on') : dim('off');
      const deps = module.requires.length ? dim(` requires: ${module.requires.join(', ')}`) : '';
      log(`  ${marker.padEnd(18)} ${bold(module.id.padEnd(18))} ${module.name}${deps}`);
    }
  }
  log(`\n${dim('Default config:')} ${relative(ROOT, flags.config || DEFAULT_CONFIG)}`);
  log(`${dim('Enable one with:')} bun run agency enable <id> --config config/clients/<client>.json`);
}

function cmdShow(flags) {
  const id = flags._[0];
  if (!id) fail('Usage: bun run agency show <block-id>');
  const registry = loadRegistry();
  const module = registry.get(id);
  if (!module) fail(`Unknown block "${id}".`);
  heading(`${module.name} (${module.id})`);
  log(`${module.description}\n`);
  log(`${dim('Version:')} ${module.version}   ${dim('Category:')} ${module.category}   ${dim('Type:')} ${module.type}`);
  log(`${dim('Requires:')} ${humanList(module.requires)}`);
  log(`${dim('Recommends:')} ${humanList(module.recommends)}`);
  log(`${dim('Conflicts:')} ${humanList(module.conflicts)}`);
  if (module.requiresPlugins.length) log(`${dim('Plugins:')} ${module.requiresPlugins.join(', ')}`);
  if (module.composer.length) log(`${dim('Composer:')} ${module.composer.join(', ')}`);

  if (Object.keys(module.settings).length) {
    heading('Settings');
    for (const [key, setting] of Object.entries(module.settings)) {
      const type = setting.type === 'array' || setting.type === 'object' ? setting.type : setting.type;
      log(`  ${bold(key)} ${dim(`(${type})`)}`);
      log(`    ${setting.label}${setting.sensitive ? red(' [sensitive]') : ''}`);
      log(`    ${dim(setting.description)}`);
      log(`    ${dim('default:')} ${JSON.stringify(setting.default)}${setting.enum ? dim(`  enum: ${setting.enum.join(' | ')}`) : ''}`);
    }
  }

  if (Object.keys(module.presets).length) {
    heading('Presets');
    for (const [name, preset] of Object.entries(module.presets)) {
      log(`  ${bold(name)} — ${preset.label || ''} ${dim(preset.description || '')}`);
    }
  }
}

function cmdPlan(flags) {
  const composition = resolveComposition(flags.config || DEFAULT_CONFIG);
  heading(`Composition: ${composition.name}`);
  log(`${dim('Config:')} ${relative(ROOT, composition.configPath)}`);
  log(`${dim('Enabled blocks:')} ${composition.modules.length}`);
  log(`${dim('Disabled blocks:')} ${composition.disabled.length}`);
  if (composition.tier) log(`${dim('Agent tier:')} ${composition.tier}`);

  for (const module of composition.modules) {
    const preset = module.preset ? magenta(` [${module.preset}]`) : '';
    log(`  ${green('✓')} ${bold(module.id)}${preset} ${dim(`v${module.version}`)} — ${module.name}`);
  }

  if (composition.autoAdded.length) {
    heading('Automatically added requirements');
    for (const item of composition.autoAdded) log(`  + ${item.id} ${dim(`(required by ${item.because})`)}`);
  }

  const dependencies = dependencySummary(composition);
  if (dependencies.plugins.length) {
    heading('WordPress plugins to install');
    for (const [plugin, owner] of dependencies.plugins) log(`  ${plugin} ${dim(`(${owner})`)}`);
  }
  if (dependencies.composer.length) {
    heading('Composer packages to require');
    for (const [pkg, owner] of dependencies.composer) log(`  ${pkg} ${dim(`(${owner})`)}`);
  }

  heading('Resolved settings');
  for (const module of composition.modules) {
    const settings = composition.settings[module.id];
    const entries = Object.entries(settings);
    if (!entries.length) continue;
    log(`  ${bold(module.id)}`);
    for (const [key, value] of entries) {
      const setting = module.settings[key];
      const shown = setting?.sensitive ? red('********') : JSON.stringify(value);
      log(`    ${key}: ${shown}`);
    }
  }
}

function cmdLint(flags) {
  const registry = loadRegistry();
  const ids = flags._.length ? flags._ : flags.all ? [...registry.keys()] : [];
  if (!ids.length) fail('Usage: bun run agency lint <block-id> [<block-id> ...] | --all');

  let failures = 0;
  for (const id of ids) {
    const module = registry.get(id);
    if (!module) {
      console.log(`${red('✗')} ${id}: not found`);
      failures += 1;
      continue;
    }
    const problems = [];
    for (const required of module.requires) {
      if (!registry.has(required)) problems.push(`requires missing block "${required}"`);
    }
    for (const conflict of module.conflicts) {
      // A client of one agent tier does not carry the other tier's modules, so those conflicts may be absent.
      const tiered = module.tier === 'one-time' || module.tier === 'premium';
      if (!registry.has(conflict) && !tiered) problems.push(`conflicts with missing block "${conflict}"`);
    }
    if (module.type !== 'config' && module.entry && !existsSync(join(module.dir, module.entry))) {
      problems.push(`entry "${module.entry}" does not exist`);
    }
    for (const [key, setting] of Object.entries(module.settings)) {
      if (!setting || typeof setting.type !== 'string' || !('default' in setting)) {
        problems.push(`${key}: needs type and default`);
        continue;
      }
      if (!checkType(setting.default, setting.type)) problems.push(`${key}: default does not match ${setting.type}`);
      if (setting.enum && !setting.enum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(setting.default))) {
        problems.push(`${key}: default is outside enum`);
      }
    }
    for (const [name, preset] of Object.entries(module.presets)) {
      if (!isPlainObject(preset.settings)) problems.push(`${name}: preset.settings must be an object`);
    }
    if (problems.length) {
      console.log(`${red('✗')} ${id}`);
      for (const problem of problems) console.log(`    ${problem}`);
      failures += 1;
    } else {
      console.log(`${green('✓')} ${id} (${Object.keys(module.settings).length} settings, ${Object.keys(module.presets).length} presets)`);
    }
  }
  if (failures) process.exit(1);
}

function cmdCatalog(flags) {
  const registry = loadRegistry();
  validateRegistry(registry);
  const markdown = catalogMarkdown([...registry.values()]);
  if (flags.out) {
    const target = resolve(flags.out);
    writeFileSync(target, markdown);
    log(`${green('✓')} Wrote ${relative(ROOT, target)} (${registry.size} blocks)`);
  } else {
    log(markdown);
  }
}

function catalogMarkdown(modules) {
  const lines = [
    '# Module catalogue',
    '',
    'Generated from `modules/*/module.json`. Regenerate with:',
    '',
    '```bash',
    'bun run agency catalog --out docs/reference/module-catalog.md',
    '```',
    '',
  ];

  for (const module of [...modules].sort((a, b) => a.id.localeCompare(b.id))) {
    lines.push(`## \`${module.id}\` — ${module.name}`, '', module.description, '');
    lines.push('| | |', '| --- | --- |');
    lines.push(`| Category | ${module.category} |`);
    if (module.tier) lines.push(`| Agent tier | ${module.tier} |`);
    lines.push(`| Type | ${module.type} |`);
    lines.push(`| Version | ${module.version} |`);
    lines.push(`| Requires | ${module.requires.join(', ') || '—'} |`);
    if (module.conflicts.length) lines.push(`| Conflicts | ${module.conflicts.join(', ')} |`);
    lines.push(`| Requires plugins | ${module.requiresPlugins.join(', ') || '—'} |`);
    lines.push(`| Composer | ${module.composer.join(', ') || '—'} |`);
    const presets = Object.entries(module.presets);
    lines.push(`| Presets | ${presets.map(([name, preset]) => `\`${name}\`${preset.label ? ` (${preset.label})` : ''}`).join(', ') || '—'} |`, '');

    const settings = Object.entries(module.settings);
    if (settings.length) {
      lines.push('### Settings', '', '| Setting | Type | Default | Description |', '| --- | --- | --- | --- |');
      for (const [key, setting] of settings) {
        const extra = setting.enum ? ` One of: ${setting.enum.map((value) => `\`${value}\``).join(', ')}.` : '';
        const range = setting.minimum !== undefined || setting.maximum !== undefined
          ? ` Range: ${setting.minimum ?? '—'}..${setting.maximum ?? '—'}.`
          : '';
        const secret = setting.sensitive ? ' **Sensitive — use an environment variable.**' : '';
        const env = setting.env ? ` Env: \`${setting.env}\`.` : '';
        const fallback = JSON.stringify(setting.default);
        const defaultValue = fallback ? `\`${fallback.replace(/\|/g, '\\|')}\`` : '—';
        const description = `${setting.description}${extra}${range}${secret}${env}`.replace(/\|/g, '\\|');
        lines.push(`| \`${key}\` | ${setting.type} | ${defaultValue} | ${description} |`);
      }
      lines.push('');
    }

    if (presets.length) {
      lines.push('### Presets', '');
      for (const [name, preset] of presets) {
        const overrides = Object.entries(preset.settings || {});
        const detail = overrides.length
          ? ` Overrides: ${overrides.map(([key, value]) => `\`${key}=${JSON.stringify(value)}\``).join(', ')}`
          : ' — inherits all defaults.';
        lines.push(`- **${name}**${preset.label ? ` — ${preset.label}` : ''}${preset.description ? `: ${preset.description}` : ''}${detail}`);
      }
      lines.push('');
    }
  }

  return `${lines.join('\n')}\n`;
}

function cmdValidate(flags) {
  const registry = loadRegistry();
  validateRegistry(registry);
  log(`${green('✓')} ${registry.size} blocks are structurally valid.`);

  const configFile = flags.config || DEFAULT_CONFIG;
  const composition = resolveComposition(configFile);
  log(`${green('✓')} ${relative(ROOT, composition.configPath)} resolves to ${composition.modules.length} blocks${composition.tier ? ` (agent tier: ${composition.tier})` : ''}.`);

  if (composition.autoAdded.length) {
    log(`${yellow('!')} ${composition.autoAdded.length} block(s) were added automatically as requirements.`);
  }

  for (const module of composition.modules) {
    if (module.entry && module.type !== 'config' && !existsSync(join(module.dir, module.entry))) {
      fail(`${module.id}: missing entry ${module.entry}`);
    }
  }
  log(`${green('✓')} All entry files exist.`);
}

function cmdSync(flags) {
  const composition = resolveComposition(flags.config || DEFAULT_CONFIG);
  const target = flags.target ? resolve(flags.target) : ROOT;
  const result = syncProject(target, composition, { link: Boolean(flags.link) });
  const dependencies = dependencySummary(composition);

  heading('Synced WordPress composition');
  log(`${green('✓')} ${composition.modules.length} blocks written to ${relative(ROOT, result.agencyDir)}`);
  log(`${green('✓')} Loader: ${relative(ROOT, join(result.siteDir, 'web', 'app', 'mu-plugins', 'agency-loader.php'))}`);
  log(`${green('✓')} Manifest: ${relative(ROOT, join(result.siteDir, 'agency.generated.json'))}`);

  if (result.pluginModules.length) {
    heading('Activate standard plugins');
    for (const module of result.pluginModules) {
      log(`  wp plugin activate ${module.id} --path=web/wp`);
    }
  }

  if (dependencies.plugins.length) {
    heading('Install required WordPress plugins');
    for (const [plugin] of dependencies.plugins) {
      log(`  wp plugin install ${plugin} --activate --path=web/wp`);
    }
  }
  if (dependencies.composer.length) {
    heading('Add Composer dependencies');
    log(`  cd wordpress/site && composer require ${dependencies.composer.map(([pkg]) => pkg).join(' ')}`);
  }

  log(`\n${dim('Start the stack:')} docker compose up -d`);
}

function cmdScaffold(flags) {
  const configFile = flags.config;
  const outFlag = flags.out;
  if (!configFile || !outFlag) {
    fail('Usage: bun run agency scaffold --config config/clients/<client>.json --out ../clients/<client>');
  }
  const composition = resolveComposition(configFile);
  for (const module of composition.modules) {
    for (const [key, definition] of Object.entries(module.settingDefinitions || {})) {
      const value = composition.settings[module.id][key];
      if (definition.sensitive && !['""', 'null', '[]', '{}'].includes(JSON.stringify(value))) {
        fail(`Scaffold refuses populated sensitive setting ${module.id}.${key}. Supply credentials separately in the new client's environment.`);
      }
    }
  }
  const destination = canonicalDestination(resolve(outFlag));
  if (flags.force) fail('Scaffold never replaces an existing client. Choose a new destination; --force is not supported.');
  const outParent = dirname(destination);
  // Validate context tooling before changing the destination. Never clone over
  // the template itself (or an ancestor/descendant) even with --force.
  const sourceRoot = realpathSync(ROOT);
  const relationship = relative(sourceRoot, destination);
  if (!relationship || relationship.split('/')[0] !== '..' || relative(destination, sourceRoot).split('/')[0] !== '..') {
    fail('Scaffold destination must be outside the template repository and its ancestors.');
  }
  const harnessSource = join(ROOT, '.agents/harness/cli.py');
  if (!existsSync(harnessSource)) fail('Missing .agents/harness/cli.py; restore the harness before scaffolding.');
  const python = spawnSync('python3', ['-c', 'import sys; sys.exit(sys.version_info < (3, 10))'], { encoding: 'utf8' });
  if (python.error || python.status !== 0) fail('Python 3.10+ is required to initialize client context.');
  if (existsSync(destination) && (!statSync(destination).isDirectory() || readdirSync(destination).length > 0)) {
    fail(`Destination ${destination} is not empty. Choose a new client path.`);
  }
  mkdirSync(outParent, { recursive: true });
  const out = mkdtempSync(join(outParent, '.agency-export-'));
  try {

  heading(`Scaffolding ${composition.name}`);
  log(`${dim('Destination:')} ${destination}`);

  const basePaths = [
    'bin',
    'contracts',
    'config/schema',
    'config/storefront-parity.json',
    'config/design-source.json',
    'docs',
    'infrastructure',
    'packages',
    'apps',
    'compose.yaml',
    'tests',
    'wordpress/themes',
    'wordpress/site',
    '.github',
    '.agents',
    '.gitignore',
    '.editorconfig',
    'AGENTS.md',
    'README.md',
    'Makefile',
    'package.json',
    'bun.lock',
    'turbo.json',
  ];

  // Docs, evidence and contracts a module declares as its own ("exclusivePaths") ship only with that module,
  // so a premium client carries no one-time authoring docs or runtime contracts and vice versa.
  const selected = new Set(composition.modules.map((module) => module.id));
  const withheldPaths = [...composition.registry.values()]
    .filter((module) => !selected.has(module.id))
    .flatMap((module) => module.exclusivePaths || []);
  const isWithheldPath = (rel) => withheldPaths.some((doc) => rel === doc || rel.startsWith(`${doc}/`));

  for (const path of basePaths) {
    const source = join(ROOT, path);
    if (!existsSync(source)) continue;
    const destination = join(out, path);
    const isSite = path === 'wordpress/site';
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(source, destination, {
      recursive: true,
      filter: (item) => {
        const rel = relative(source, item);
        if (!isCleanScaffoldPath(source, item)) return false;
        if (isWithheldPath(relative(ROOT, item))) return false;
        if (isSite) return isCleanSitePath(rel);
        return true;
      },
    });
  }

  // Copy only the selected blocks.
  mkdirSync(join(out, 'modules'), { recursive: true });
  for (const module of composition.modules) {
    cpSync(module.dir, join(out, 'modules', module.id), {
      recursive: true,
      filter: (item) => isCleanScaffoldPath(module.dir, item),
    });
  }

  if (existsSync(join(out, 'docs', 'reference'))) {
    writeFileSync(join(out, 'docs', 'reference', 'module-catalog.md'), catalogMarkdown(composition.modules.map((module) => composition.registry.get(module.id))));
  }

  const standaloneConfig = {
    name: composition.name,
    ...(composition.config.tier ? { tier: composition.config.tier } : {}),
    site: composition.site,
    modules: composition.modules.map((module) => module.id),
    presets: Object.fromEntries(composition.modules.filter((module) => module.preset).map((module) => [module.id, module.preset])),
    settings: composition.settings,
    notes: composition.config.notes || '',
  };
  writeJson(join(out, 'agency.config.json'), standaloneConfig);
  const packageJson = readJson(join(out, 'package.json'));
  packageJson.name = composition.name;
  writeJson(join(out, 'package.json'), packageJson);

  // Generate from the cleaned destination, never re-read private source modules.
  const clientComposition = {...composition, modules: composition.modules.map(module => ({...module, dir: join(out, 'modules', module.id)}))};
  syncProject(out, clientComposition, { link: false });
  const lock = spawnSync('bun', ['install', '--lockfile-only', '--ignore-scripts'], {cwd: out, encoding: 'utf8'});
  if (lock.error || lock.status !== 0) fail(`Client lockfile generation failed: ${lock.error?.message || lock.stderr}`);
  const exportCheck = join(out, '.agents/harness/export_policy.py');
  if (existsSync(exportCheck)) {
    const check = spawnSync('python3', [exportCheck, '--check-tree', out], {encoding: 'utf8'});
    if (check.status !== 0) fail(`Client export safety check failed: ${check.stdout || check.stderr}`);
  }
  const project = `${composition.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40)}-${randomBytes(4).toString('hex')}`;
  writeJson(join(out, 'config/runtime.json'), {schema_version: 1, project, httpPort: 0, mailPort: 0, smtpPort: 0});
  writeFileSync(join(out, '.env'), `COMPOSE_PROJECT_NAME=${project}\nAGENCY_HTTP_PORT=0\nAGENCY_MAIL_PORT=0\nAGENCY_SMTP_PORT=0\n`);

  // Never copy ROOT/context: it may contain private material from another
  // client. Initialize clean identity and index the selected-only destination.
  for (const args of [
    ['init', '--client', composition.name, '--platform', 'wordpress'],
    ['scan'],
  ]) {
    const result = spawnSync('python3', [join(out, '.agents/harness/cli.py'), '--root', out, ...args], {
      cwd: out,
      encoding: 'utf8',
    });
    if (result.error || result.status !== 0) {
      fail(`Client context ${args[0]} failed: ${result.error?.message || result.stderr || result.stdout}. Destination was retained for inspection.`);
    }
    if (args[0] === 'init' && existsSync(exportCheck)) {
      const provenance = spawnSync('python3', [exportCheck, '--plan', out, '--platform', 'wordpress'], {encoding: 'utf8'});
      if (provenance.status !== 0) fail('Cannot record client source provenance.');
      const exported = JSON.parse(provenance.stdout);
      writeJson(join(out, 'context/template-export.json'), {schema_version: 1, platform: 'wordpress', policy_version: exported.policy_version, roots: exported.roots, files: exported.files});
    }
  }

  const moduleRows = composition.modules
    .map((module) => `| \`${module.id}\` | ${module.name} | ${module.version} | ${module.preset || 'default'} |`)
    .join('\n');
  writeFileSync(
    join(out, 'CLIENT.md'),
    `# ${composition.name}\n\nGenerated from the agency WordPress block boilerplate.\n\n` +
      `## Included blocks\n\n| Block | Name | Version | Preset |\n| --- | --- | --- | --- |\n${moduleRows}\n\n` +
      `## Next steps\n\n1. Install workspace dependencies with \`bun install\`.\n` +
      `2. Start Docker Desktop, then run \`bun run dev\` for setup and all local services.\n` +
      `3. Tune values in \`agency.config.json\` and run \`bun run blocks:sync\`.\n` +
      `4. Remove blocks you do not need with \`bun run agency disable <id>\`.\n` +
      `5. Put this client's PRD/assets/products under \`context/\`, then run \`python3 .agents/harness/cli.py resume\`.\n` +
      `6. Configure actual dashboard controls for client-owned content/design; developer JSON is not the client editing interface.\n`,
  );

  if (canonicalDestination(resolve(outFlag)) !== destination) fail('Destination ancestry changed during export.');
  if (existsSync(destination)) {
    if (readdirSync(destination).length) fail('Destination became nonempty during export.');
    rmdirSync(destination);
  }
  renameSync(out, destination);
  initClientGit(destination, composition.name);
  log(`${green('✓')} Copied ${composition.modules.length} selected blocks only`);
  log(`${green('✓')} Standalone config: ${join(destination, 'agency.config.json')}`);
  log(`\n${dim('Next:')} cd ${destination} && bun run blocks:plan`);
  } catch (error) {
    rmSync(out, {recursive: true, force: true});
    throw error;
  }
}

function canonicalDestination(path) {
  const missing = [];
  let ancestor = path;
  while (!existsSync(ancestor)) {
    if (lstatSafe(ancestor)?.isSymbolicLink()) fail('Destination contains a broken symlink.');
    missing.unshift(ancestor.slice(dirname(ancestor).length + 1));
    ancestor = dirname(ancestor);
  }
  if (lstatSync(ancestor).isSymbolicLink() && ancestor === path) fail('Destination must not be a symlink.');
  return join(realpathSync(ancestor), ...missing);
}
function lstatSafe(path) { try { return lstatSync(path); } catch { return null; } }

function initClientGit(destination, name) {
  const git = (args) => spawnSync('git', args, { cwd: destination, encoding: 'utf8' });
  const init = git(['init']);
  if (init.error || init.status !== 0) fail(`Client exported but git init failed: ${init.error?.message || init.stderr}`);
  const add = git(['add', '-A']);
  if (add.error || add.status !== 0) fail('Client exported but git add failed.');
  const commit = git(['-c', 'user.name=agency', '-c', 'user.email=agency@localhost', 'commit', '-m', `Initial client scaffold: ${name}`]);
  if (commit.error || commit.status !== 0) fail(`Client exported but git commit failed: ${commit.error?.message || commit.stderr}`);
}

function isCleanScaffoldPath(source, item) {
  // Do not follow a link into another client, local dependency or secret tree.
  if (lstatSync(item).isSymbolicLink()) return false;
  const parts = relative(source, item).split(/[\\/]/).filter(Boolean);
  const ignored = new Set(['node_modules', 'vendor', '.git', '__pycache__', '.turbo', '.cache', 'context', 'artifacts', 'backups', 'backup', 'coverage', 'test-results', 'playwright-report', 'dist', 'build']);
  if (parts.some((part) => ignored.has(part))) return false;
  const name = parts.at(-1) || '';
  if (name.startsWith('.env') && name !== '.env.example') return false;
  if (name === '.DS_Store' || /\.(?:pyc|sqlite|sqlite3|sql|pem|key|p12|pfx|log)(?:\.(?:gz|zip|bz2|xz))?$|\.(?:tar\.gz|tgz)$/i.test(name)) return false;
  return true;
}

function isCleanSitePath(rel) {
  if (rel === 'web/wp' || rel.startsWith('web/wp/')) return false;
  if (rel.startsWith('vendor')) return false;
  if (rel.includes('/agency/') || rel.endsWith('/agency-loader.php')) return false;
  if (rel === '.env' || rel === '.env.local' || rel.endsWith('/.env') || rel.endsWith('/agency.generated.json')) return false;
  if (rel.endsWith('/debug.log') || rel.endsWith('/.DS_Store')) return false;
  if (rel.startsWith('web/app/uploads')) return false;
  if (rel.startsWith('web/app/plugins/') && !rel.endsWith('.gitkeep')) return false;
  if (rel.startsWith('web/app/mu-plugins/') && !rel.endsWith('.gitkeep')) return false;
  if (rel.startsWith('web/app/themes/') && !rel.endsWith('.gitkeep')) return false;
  if (rel.startsWith('web/app/upgrade') || rel.startsWith('web/app/cache')) return false;
  return true;
}

function cmdToggle(id, enable, flags) {
  if (!id) fail(`Usage: bun run agency ${enable ? 'enable' : 'disable'} <block-id> [--config <file>]`);
  const registry = loadRegistry();
  if (!registry.has(id)) fail(`Unknown block "${id}".`);
  const module = registry.get(id);
  if (module.always && !enable) fail(`"${id}" is a foundation block and cannot be disabled.`);

  const file = resolve(flags.config || DEFAULT_CONFIG);
  const raw = readJson(file);
  const isChild = Boolean(raw.extends);

  if (isChild) {
    raw.include = Array.isArray(raw.include) ? raw.include : [];
    raw.exclude = Array.isArray(raw.exclude) ? raw.exclude : [];
    if (enable) {
      raw.include = [...new Set([...raw.include, id])];
      raw.exclude = raw.exclude.filter((entry) => entry !== id);
    } else {
      raw.include = raw.include.filter((entry) => entry !== id);
      raw.exclude = [...new Set([...raw.exclude, id])];
    }
  } else {
    raw.modules = Array.isArray(raw.modules) ? raw.modules : [];
    if (enable) raw.modules = [...new Set([...raw.modules, id])];
    else raw.modules = raw.modules.filter((entry) => entry !== id);
  }

  writeJson(file, raw);
  log(`${green('✓')} ${enable ? 'Enabled' : 'Disabled'} ${bold(id)} in ${relative(ROOT, file)}`);

  const composition = resolveComposition(file);
  log(`${dim('Composition now has')} ${composition.modules.length} ${dim('blocks.')}`);
  if (composition.autoAdded.length) {
    log(`${yellow('!')} Auto-added requirements: ${composition.autoAdded.map((item) => item.id).join(', ')}`);
  }
}

function cmdNewModule(flags) {
  const id = flags._[0];
  if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) fail('Usage: bun run agency new-module <kebab-case-id>');
  const template = join(MODULES_DIR, '_template');
  if (!existsSync(template)) fail('modules/_template is missing.');
  const destination = join(MODULES_DIR, id);
  if (existsSync(destination)) fail(`modules/${id} already exists.`);

  cpSync(template, destination, { recursive: true });
  const replace = (file) => {
    const content = readFileSync(file, 'utf8')
      .replaceAll('__ID__', id)
      .replaceAll('__NAME__', id.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join(' '));
    writeFileSync(file, content);
  };
  replace(join(destination, 'module.json'));
  const entryFile = join(destination, '__ID__.php');
  if (existsSync(entryFile)) {
    replace(entryFile);
    renameSync(entryFile, join(destination, `${id}.php`));
  }

  log(`${green('✓')} Created modules/${id}`);
  log(`${dim('Next:')} edit module.json, implement the entry file, then run bun run agency validate`);
}

function cmdDoctor() {
  heading('Agency block doctor');
  const checks = [
    ['Node.js', () => process.version],
    ['Bun', () => (typeof Bun !== 'undefined' ? `v${Bun.version}` : 'not running under Bun')],
    ['Composer', () => commandVersion('composer --version')],
    ['PHP', () => commandVersion('php --version')],
    ['Docker', () => commandVersion('docker --version')],
    ['WordPress core', () => (existsSync(join(SITE_DIR, 'web', 'wp', 'wp-load.php')) ? 'installed in web/wp' : 'not installed yet')],
    ['Vendor', () => (existsSync(join(SITE_DIR, 'vendor', 'autoload.php')) ? 'composer dependencies installed' : 'run composer install')],
    ['Generated loader', () => (existsSync(LOADER_FILE) ? 'present' : 'run bun run agency sync')],
    ['.env', () => (existsSync(join(SITE_DIR, '.env')) ? 'present' : 'copy .env.example')],
  ];
  for (const [label, check] of checks) {
    let value;
    try {
      value = check();
    } catch {
      value = red('missing');
    }
    log(`  ${label.padEnd(18)} ${value}`);
  }
}

function commandVersion(command) {
  const result = spawnSync('sh', ['-lc', command], { encoding: 'utf8' });
  if (result.status !== 0) return red('missing');
  return result.stdout.trim().split('\n')[0];
}

function cmdWp(args) {
  if (!args.length) fail('Usage: bun run agency wp <wp-cli command> [args]');
  const result = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'wordpress', 'wp', '--allow-root', ...args],
    { stdio: 'inherit', cwd: ROOT },
  );
  process.exit(result.status ?? 1);
}

function cmdSetup(flags) {
  const script = join(ROOT, 'infrastructure', 'scripts', 'setup-wordpress.sh');
  if (!existsSync(script)) fail('infrastructure/scripts/setup-wordpress.sh is missing.');
  const env = { ...process.env };
  if (flags.config) {
    env.AGENCY_CONFIG = resolve(flags.config);
  }
  const result = spawnSync('bash', [script], { stdio: 'inherit', cwd: ROOT, env });
  process.exit(result.status ?? 1);
}

// ---------------------------------------------------------------------------
// Installable "Agency Agents" plugin
// ---------------------------------------------------------------------------

const AGENTS_PLUGIN_SLUG = 'agency-agents';
// Only vendored demo fixtures ship, and only with the one-time module that imports them. Every other
// fixture can be real client data and must never be packaged.
const AGENTS_PLUGIN_SAMPLES = {
  email: { module: 'email-automation', files: ['northwind-b1-runtime.bundle.json'] },
  whatsapp: { module: 'whatsapp-automation', files: ['northstar-demo.bundle.json'] },
};

/**
 * Modules packed into the plugin: agency-agents plus one agent tier and the engines it requires. A composition
 * that already selects a tier (a scaffolded client) packs exactly its agent modules; otherwise --tier picks
 * one (default one-time). Non-agent requirements such as core or woocommerce stay with the host site.
 */
function agentsPluginModuleIds(registry, flags) {
  if (flags.tier !== undefined && !CLIENT_TIERS.includes(flags.tier)) fail(`--tier must be one of: ${CLIENT_TIERS.join(', ')}.`);
  const isAgentModule = (id) => id === 'agency-agents' || Boolean(registry.get(id)?.tier);
  const composition = resolveComposition(flags.config || DEFAULT_CONFIG);
  const fromComposition = !flags.tier && composition.tier;
  const tier = flags.tier || composition.tier || 'one-time';
  const ids = new Set(['agency-agents']);
  for (const module of fromComposition ? composition.modules : registry.values()) {
    if (fromComposition ? isAgentModule(module.id) : module.tier === tier) ids.add(module.id);
  }
  for (const id of ids) {
    const module = registry.get(id);
    if (!module) fail(`The Agency Agents plugin needs block "${id}", which is missing from modules/.`);
    for (const required of module.requires || []) if (isAgentModule(required)) ids.add(required);
  }
  const rank = (id) => (id === 'agency-agents' ? 0 : registry.get(id).tier === 'engine' ? 1 : 2);
  return { tier, ids: [...ids].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)) };
}

function agentsPluginComposition(registry, moduleIds) {
  const modules = [];
  const settings = {};
  for (const id of moduleIds) {
    const module = registry.get(id);
    if (!module) fail(`The Agency Agents plugin needs block "${id}", which is missing from modules/.`);
    const values = {};
    for (const [key, definition] of Object.entries(module.settings)) {
      // Secrets are entered per site in the setup wizard; a packaged default must never carry one.
      values[key] = definition.sensitive ? (definition.type === 'string' ? '' : null) : structuredClone(definition.default);
    }
    modules.push({ ...module, preset: null, settingDefinitions: module.settings, settings: values });
    settings[id] = values;
  }
  return { name: 'Agency Agents', site: {}, modules, settings, disabled: [] };
}

function copyAgentsPluginModule(module, destination) {
  cpSync(module.dir, destination, {
    recursive: true,
    filter: (source) => {
      if (!isCleanScaffoldPath(module.dir, source)) return false;
      const parts = relative(module.dir, source).split(/[\\/]/).filter(Boolean);
      if (!parts.length) return true;
      if (parts.includes('tests')) return false;
      if (parts.length === 1 && ['bin', 'plugin', 'languages', 'README.md', 'module.json'].includes(parts[0])) return false;
      return parts.at(-1) !== '.DS_Store';
    },
  });
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal deterministic zip writer (deflate, UTF-8 names, fixed 1980-01-01 mtimes, no zip64). */
function writeZip(zipFile, baseDir, topFolder) {
  const entries = [];
  const walk = (dir, prefix) => {
    entries.push({ name: `${prefix}/`, dir: true });
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path, `${prefix}/${name}`);
      else entries.push({ name: `${prefix}/${name}`, data: readFileSync(path) });
    }
  };
  walk(baseDir, topFolder);
  const DOS_TIME = 0;
  const DOS_DATE = (0 << 9) | (1 << 5) | 1;
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const raw = entry.dir ? Buffer.alloc(0) : entry.data;
    const deflated = entry.dir ? raw : deflateRawSync(raw, { level: 9 });
    const method = !entry.dir && deflated.length < raw.length ? 8 : 0;
    const body = method === 8 ? deflated : raw;
    const crc = entry.dir ? 0 : crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(entry.dir ? ((0o40755 << 16) | 0x10) >>> 0 : (0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  if (entries.length > 0xffff || offset > 0xffffffff) fail('The plugin is too large for a zip without zip64.');
  writeFileSync(zipFile, Buffer.concat([...locals, ...centrals, end]));
  return entries.length;
}

function cmdPackageAgents(flags) {
  const registry = loadRegistry();
  validateRegistry(registry);
  const source = join(MODULES_DIR, AGENTS_PLUGIN_SLUG);
  const version = readJson(join(source, 'module.json')).version;
  const outDir = resolve(typeof flags.out === 'string' ? flags.out : join(ROOT, 'dist'));
  const build = join(outDir, AGENTS_PLUGIN_SLUG);
  if (!existsSync(join(source, 'plugin', 'agency-agents.php'))) fail('modules/agency-agents/plugin/agency-agents.php is missing.');

  rmSync(build, { recursive: true, force: true });
  mkdirSync(join(build, 'includes'), { recursive: true });
  for (const name of readdirSync(join(source, 'plugin')).sort()) {
    if (name.startsWith('.')) continue;
    cpSync(join(source, 'plugin', name), join(build, name), { recursive: true });
  }
  mkdirSync(join(build, 'languages'), { recursive: true });
  if (existsSync(join(source, 'languages'))) {
    cpSync(join(source, 'languages'), join(build, 'languages'), { recursive: true, filter: (item) => isCleanScaffoldPath(join(source, 'languages'), item) });
  }

  const { tier, ids: moduleIds } = agentsPluginModuleIds(registry, flags);
  const composition = agentsPluginComposition(registry, moduleIds);
  writeFileSync(join(build, 'includes', 'helpers.php'), helpersPhp());
  writeFileSync(join(build, 'includes', 'manifest.php'), manifestPhp(composition));
  writeFileSync(join(build, 'includes', 'config.php'), configPhp(composition));

  for (const module of composition.modules) copyAgentsPluginModule(module, join(build, 'modules', module.id));

  const contracts = join(ROOT, 'contracts', 'agency');
  for (const [channel, { module, files }] of Object.entries(AGENTS_PLUGIN_SAMPLES)) {
    if (!moduleIds.includes(module)) continue;
    for (const file of files) {
      const from = join(contracts, channel, 'fixtures', file);
      if (!existsSync(from)) continue;
      mkdirSync(join(build, 'contracts', 'agency', channel, 'fixtures'), { recursive: true });
      cpSync(from, join(build, 'contracts', 'agency', channel, 'fixtures', file));
    }
  }
  if (existsSync(join(contracts, 'telemetry'))) {
    cpSync(join(contracts, 'telemetry'), join(build, 'contracts', 'agency', 'telemetry'), { recursive: true, filter: (item) => isCleanScaffoldPath(join(contracts, 'telemetry'), item) });
  }

  heading(`Agency Agents ${version}`);
  log(`  ${green('built')} ${build}`);
  if (flags.zip) {
    const zipFile = join(outDir, `${AGENTS_PLUGIN_SLUG}-${version}.zip`);
    const count = writeZip(zipFile, build, AGENTS_PLUGIN_SLUG);
    log(`  ${green('zipped')} ${zipFile} ${dim(`(${count} entries)`)}`);
  }
  log(`  ${dim(`tier: ${tier}; modules: ${moduleIds.join(', ')}`)}`);
}

function cmdHelp() {
  log(`
${bold('agency')} — compose WordPress from service blocks

${bold('Commands')}
  list                              List blocks and whether they are enabled
  show <id>                         Show a block's tunable settings and presets
  plan [--config <file>]            Resolve a client composition
  sync [--config <file>] [--link]   Generate loader + config into wordpress/site
  scaffold --config <file> --out <dir> [--force]
                                    Build a standalone client repo from selected blocks
  enable <id> [--config <file>]     Enable a block in a client config
  disable <id> [--config <file>]    Disable a block in a client config
  new-module <id>                   Scaffold a new block
  lint <id...> | --all              Validate one or more block directories
  validate [--config <file>]        Validate blocks and composition
  catalog [--out <file>]            Generate the markdown block catalogue
  wp <args...>                      Run WP-CLI inside the WordPress container
  setup [--config <file>]           Bootstrap WordPress, plugins and content with WP-CLI
  package-agents [--out <dir>] [--zip] [--tier one-time|premium] [--config <file>]
                                    Build the installable Agency Agents plugin (default dist/)
  doctor                            Check the local toolchain

${bold('Examples')}
  bun run agency plan --config config/clients/example-store.json
  bun run agency setup --config config/clients/example-store.json
  bun run agency scaffold --config config/clients/example-store.json --out ../clients/acme
`);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function main() {
  const [command = 'help', ...rest] = process.argv.slice(2);

  // WP-CLI arguments must pass through untouched.
  if (command === 'wp') return cmdWp(rest);

  const flags = parseFlags(rest);
  switch (command) {
    case 'list':
    case 'ls':
      return cmdList(flags);
    case 'show':
      return cmdShow(flags);
    case 'plan':
      return cmdPlan(flags);
    case 'lint':
      return cmdLint(flags);
    case 'catalog':
      return cmdCatalog(flags);
    case 'validate':
    case 'check':
      return cmdValidate(flags);
    case 'sync':
    case 'build':
      return cmdSync(flags);
    case 'scaffold':
    case 'create':
      return cmdScaffold(flags);
    case 'enable':
      return cmdToggle(flags._[0], true, flags);
    case 'disable':
      return cmdToggle(flags._[0], false, flags);
    case 'new-module':
      return cmdNewModule(flags);
    case 'setup':
      return cmdSetup(flags);
    case 'package-agents':
      return cmdPackageAgents(flags);
    case 'doctor':
      return cmdDoctor();
    case 'help':
    case '--help':
    case '-h':
      return cmdHelp();
    default:
      fail(`Unknown command "${command}". Run "bun run agency help".`);
  }
}

try {
  main();
} catch (error) {
  if (error instanceof AgencyError) {
    console.error(`\n${red('agency:')} ${error.message}\n`);
    process.exit(1);
  }
  throw error;
}
