#!/usr/bin/env node
/**
 * Design-system token parity for the Shopify storefront.
 *
 * Three layers, only the first two are checked:
 *   1. apps/storefront/app/tokens.default.css  agency default baseline (the contract)
 *   2. apps/storefront/app/tokens.css           agency core; its mapped roles must equal (1)
 *   3. apps/storefront/app/client-theme.css     client overrides (`:root`), NEVER checked
 *
 * Checks:
 *   A. baseline (1) == design_system agency-default-light       (needs design_system/)
 *   B. core (2) == baseline (1) for every mapped role            (offline, always runs)
 *
 * A missing design system FAILS when CI=true in the agency template and warns
 * otherwise (client repos and local runs). Set DESIGN_SYSTEM_PARITY=required or
 * DESIGN_SYSTEM_PARITY=optional to force either behaviour. In client repos a
 * B mismatch is a warning: move the override into client-theme.css.
 *
 *   bun run check:design-system
 *   DESIGN_SYSTEM_DIR=/path/to/design_system bun run check:design-system
 *   node scripts/check-design-system-parity.mjs --write-baseline   # after a DS release
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const designSystemDir =
  process.env.DESIGN_SYSTEM_DIR ?? resolve(repoRoot, "../../design_system");
const resolvedTokensPath = resolve(
  designSystemDir,
  "tokens/resolved-design-tokens.generated.json",
);
const appDir = resolve(repoRoot, "apps/storefront/app");
const baselinePath = resolve(appDir, "tokens.default.css");
const coreTokensPath = resolve(appDir, "tokens.css");

function isClientRepo() {
  try {
    const project = JSON.parse(readFileSync(resolve(repoRoot, "context/project.json"), "utf8"));
    return Boolean(project.client_id) && project.client_id !== "shopify-template";
  } catch {
    return false;
  }
}
const client = isClientRepo();
const mode = process.env.DESIGN_SYSTEM_PARITY;
const designSystemRequired =
  mode === "required" || (mode !== "optional" && process.env.CI === "true" && !client);

/** design-system role -> storefront custom property */
const MAP = {
  "semantic.color.canvas": "--color-canvas",
  "semantic.color.surface": "--color-surface",
  "semantic.color.surface-subtle": "--color-surface-secondary",
  "semantic.color.text": "--color-on-surface",
  "semantic.color.text-muted": "--color-on-surface-secondary",
  "semantic.color.border": "--color-border",
  "semantic.color.border-strong": "--color-border-strong",
  "semantic.color.action": "--color-primary",
  "semantic.color.on-action": "--color-interactive-text",
  "semantic.color.danger": "--color-danger",
  "semantic.color.warning": "--color-warning",
  "semantic.color.info": "--color-info",
  "semantic.color.success": "--color-success",
  "semantic.color.sale": "--color-sale",
  "semantic.color.rating": "--color-rating",
  "semantic.color.rating-ink": "--color-rating-ink",
  "semantic.color.rating-star": "--color-rating-star",
  "semantic.radius.control": "--radius-button",
  "semantic.radius.card": "--radius-card",
  "semantic.control.height": "--spacing-control-height",
  "semantic.layout.content": "--spacing-page",
  "semantic.layout.gutter": "--spacing-margin",
  "shadow.subtle": "--shadow-sm",
  "shadow.raised": "--shadow",
  "family.body": "--font-body",
};

function readCssVariables(file) {
  const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const values = new Map();
  for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    // Keep the first declaration (the base block) so responsive overrides later
    // in the file do not create false drift.
    if (!values.has(match[1])) values.set(match[1], match[2].trim());
  }
  return values;
}

function normalize(value) {
  let text = String(value).trim().toLowerCase();
  const hex = text.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3 || raw.length === 4) raw = raw.split("").map((c) => c + c).join("");
    const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(raw.slice(i, i + 2), 16));
    return `rgb(${r} ${g} ${b})`;
  }
  text = text.replace(/rgba?\(([^)]+)\)/g, (_, body) => {
    const parts = body.replace("/", " ").trim().split(/\s+/);
    const [r, g, b] = parts.slice(0, 3).map(Number);
    return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
  });
  return text
    .replace(/(-?[\d.]+)px/g, (_, number) => String(Number(number)))
    .replace(/["']/g, "")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}
function comparable(value) {
  const normalized = normalize(value);
  if (normalized.startsWith("rgb(")) return normalized;
  const rem = normalized.match(/^(-?[\d.]+)rem$/);
  return rem ? String(Number(rem[1]) * 16) : normalized;
}
function hex(value) {
  const m = String(value).match(/^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\)$/);
  if (!m || (m[4] !== undefined && Number(m[4]) !== 1)) return String(value);
  return "#" + m.slice(1, 4).map((n) => Math.round(Number(n)).toString(16).padStart(2, "0")).join("");
}
function compare(expectedMap, actualMap, label) {
  const mismatches = [];
  let checked = 0;
  for (const [role, property] of Object.entries(MAP)) {
    const expected = expectedMap(role, property);
    const actual = actualMap.get(property);
    // A role the reference side does not define has nothing to check. A role it
    // DOES define but the checked side lacks is drift, not a pass.
    if (expected === undefined) continue;
    checked += 1;
    if (actual === undefined) {
      mismatches.push({ role, property, expected: String(expected), actual: "(missing)", label });
    } else if (comparable(expected) !== comparable(actual)) {
      mismatches.push({ role, property, expected: String(expected), actual, label });
    }
  }
  return { mismatches, checked };
}
function report(title, items) {
  console.error(`${title} (${items.length}):`);
  for (const item of items) {
    console.error(`  ${item.property.padEnd(30)} expected ${item.expected.padEnd(30)} got ${item.actual}`);
  }
}

const designSystemPresent = existsSync(resolvedTokensPath);
const theme = designSystemPresent
  ? JSON.parse(readFileSync(resolvedTokensPath, "utf8"))["agency-default-light"]
  : undefined;
if (designSystemPresent && !theme) {
  console.error("error: agency-default-light theme missing from resolved tokens");
  process.exit(1);
}

if (process.argv.includes("--write-baseline")) {
  if (!theme) {
    console.error(`error: --write-baseline needs the design system (looked in ${designSystemDir})`);
    process.exit(1);
  }
  const current = readFileSync(baselinePath, "utf8");
  const header = current.slice(0, current.indexOf(":root"));
  const lines = Object.entries(MAP).map(([role, property]) => {
    const value = theme[role];
    return value === undefined ? null : `  ${property}: ${hex(value)};`;
  }).filter(Boolean);
  writeFileSync(baselinePath, `${header}:root {\n${lines.join("\n")}\n}\n`);
  console.log(`wrote ${lines.length} baseline roles to ${baselinePath}`);
  process.exit(0);
}

if (!existsSync(baselinePath)) {
  console.error(`error: missing parity baseline ${baselinePath}`);
  process.exit(1);
}
const baseline = readCssVariables(baselinePath);
const core = readCssVariables(coreTokensPath);
let failed = false;

// A. baseline vs design system
if (theme) {
  const a = compare((role) => theme[role], baseline, "baseline");
  if (a.mismatches.length) {
    report("design-system drift: tokens.default.css differs from agency-default-light", a.mismatches);
    console.error(
      "\nThe agency default moved. Review the design-system release, then run\n" +
        "  node scripts/check-design-system-parity.mjs --write-baseline\n" +
        "and update the agency core in tokens.css (never client-theme.css) to match.",
    );
    failed = true;
  } else {
    console.log(`baseline in sync: ${a.checked} roles match design_system agency-default-light.`);
  }
} else if (designSystemRequired) {
  console.error(
    `error: design system not found at ${designSystemDir} (CI=true in the agency template).\n` +
      "Check out design_system/ beside boilerplate/ or set DESIGN_SYSTEM_DIR. " +
      "Set DESIGN_SYSTEM_PARITY=optional only for a deliberate standalone build.",
  );
  failed = true;
} else {
  console.warn(
    `warning: design system not found at ${designSystemDir}; skipped baseline-vs-design-system check. ` +
      "Set DESIGN_SYSTEM_DIR to run it.",
  );
}

// B. agency core vs baseline (offline)
const b = compare((_, property) => baseline.get(property), core, "core");
if (b.mismatches.length) {
  if (client) {
    report("warning: tokens.css overrides agency defaults directly", b.mismatches);
    console.warn("Move these into apps/storefront/app/client-theme.css (:root) so upgrades stay clean.");
  } else {
    report("agency core drift: tokens.css differs from tokens.default.css", b.mismatches);
    console.error(
      "\nClient/brand changes belong in apps/storefront/app/client-theme.css. An intentional\n" +
        "agency default change must land in design_system/ first, then --write-baseline.",
    );
    failed = true;
  }
} else {
  console.log(`agency core in sync: ${b.checked} roles in tokens.css match tokens.default.css.`);
}

process.exit(failed ? 1 : 0);
