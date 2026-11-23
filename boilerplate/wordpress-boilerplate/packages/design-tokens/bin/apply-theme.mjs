#!/usr/bin/env node
/**
 * Merge generated design-token settings into an existing theme.json.
 *
 * This is intentionally opt-in: the generator never edits the active theme.
 * Arrays (palette, fontSizes, spacingSizes, shadow presets) are replaced so the
 * generated presets stay authoritative; every other theme.json key is kept.
 *
 * Dependency-free: node:fs, node:path and node:url only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, '..');
const repositoryRoot = path.resolve(packageRoot, '..', '..');

const DEFAULT_THEME = path.join(
  repositoryRoot,
  'wordpress',
  'themes',
  'agency-block-theme',
  'theme.json',
);
const DEFAULT_TOKENS = path.join(packageRoot, 'generated', 'theme-json.tokens.json');

function printHelp() {
  console.log(`Usage: node bin/apply-theme.mjs [options]

Deep-merge generated token settings into a theme.json file. All unmanaged
theme.json content (styles, templates, templateParts, other settings) is kept.

Options:
  --theme <file>    Target theme.json. Default: wordpress/themes/agency-block-theme/theme.json
  --tokens <file>   Generated fragment. Default: generated/theme-json.tokens.json
  --dry-run         Report what would change without writing.
  --help, -h        Show this help.

Examples:
  node packages/design-tokens/bin/apply-theme.mjs --dry-run
  node packages/design-tokens/bin/apply-theme.mjs
  node packages/design-tokens/bin/apply-theme.mjs --theme path/to/theme.json --tokens generated/theme-json.tokens.json
`);
}

function parseArgs(argv) {
  const args = {
    theme: DEFAULT_THEME,
    tokens: DEFAULT_TOKENS,
    dryRun: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--help' || arg === '-h') {
      args.help = true;
      continue;
    }

    if (arg === '--dry-run') {
      args.dryRun = true;
      continue;
    }

    const inline = arg.match(/^--(theme|tokens)=(.*)$/);
    if (inline) {
      args[inline[1]] = inline[2];
      continue;
    }

    if (arg === '--theme' || arg === '--tokens') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      args[arg.slice(2)] = value;
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}\nRun with --help for usage.`);
  }

  return args;
}

function readJson(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read ${filePath}: ${error.message}`);
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${filePath}: ${error.message}`);
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(base, override) {
  if (override === undefined) {
    return base;
  }
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return override;
  }

  const merged = { ...base };
  for (const [key, value] of Object.entries(override)) {
    merged[key] = key in merged ? deepMerge(merged[key], value) : value;
  }
  return merged;
}

function countPresets(settings) {
  return [
    settings?.color?.palette?.length ?? 0,
    settings?.typography?.fontSizes?.length ?? 0,
    settings?.typography?.fontFamilies?.length ?? 0,
    settings?.spacing?.spacingSizes?.length ?? 0,
    settings?.shadow?.presets?.length ?? 0,
  ];
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const themePath = path.resolve(process.cwd(), args.theme);
  const tokensPath = path.resolve(process.cwd(), args.tokens);

  const theme = readJson(themePath);
  const fragment = readJson(tokensPath);

  if (!isPlainObject(fragment.settings)) {
    throw new Error(
      `${tokensPath} has no settings object. ` +
        'Pass a file produced by bin/generate.mjs (theme-json.tokens.json).',
    );
  }

  const mergedTheme = {
    ...theme,
    settings: deepMerge(isPlainObject(theme.settings) ? theme.settings : {}, fragment.settings),
  };

  const [palette, fontSizes, fontFamilies, spacing, shadows] = countPresets(
    mergedTheme.settings,
  );

  console.log(`Theme:   ${themePath}`);
  console.log(`Tokens:  ${tokensPath}`);
  console.log(
    `Presets: ${palette} colors, ${fontSizes} font sizes, ${fontFamilies} families, ` +
      `${spacing} spacing sizes, ${shadows} shadows`,
  );

  if (args.dryRun) {
    console.log('Dry run: theme.json was not modified.');
    return;
  }

  const relativeTokens = path.relative(repositoryRoot, tokensPath);
  if (themePath === DEFAULT_THEME && (relativeTokens.startsWith('..') || path.isAbsolute(relativeTokens))) {
    throw new Error('Copy the client token fragment into this repository before applying it.');
  }
  fs.writeFileSync(themePath, `${JSON.stringify(mergedTheme, null, 2)}\n`, 'utf8');
  if (themePath === DEFAULT_THEME) {
    fs.mkdirSync(path.join(repositoryRoot, 'config'), {recursive: true});
    fs.writeFileSync(path.join(repositoryRoot, 'config/design-source.json'), JSON.stringify({schema_version: 1, tokens_fragment: relativeTokens.split(path.sep).join('/')}, null, 2) + '\n');
  }
  console.log('Merged token settings into theme.json (all other content preserved).');
}

try {
  main();
} catch (error) {
  console.error(`\n[design-tokens] ${error.message}\n`);
  process.exitCode = 1;
}
