#!/usr/bin/env node
/**
 * Verify the Shopify boilerplate's design tokens still match the external
 * design_system agency-default light theme.
 *
 * The design system is a sibling repository, not a workspace dependency, so the
 * check skips with a notice when it is absent. Run it after a design-system
 * release and before shipping a storefront change:
 *
 *   bun run check:design-system
 *   DESIGN_SYSTEM_DIR=/path/to/design_system bun run check:design-system
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const designSystemDir =
  process.env.DESIGN_SYSTEM_DIR ?? resolve(repoRoot, "../../design_system");
const resolvedTokensPath = resolve(
  designSystemDir,
  "tokens/resolved-design-tokens.generated.json",
);
const storefrontTokensPath = resolve(repoRoot, "apps/storefront/app/tokens.css");

if (!existsSync(resolvedTokensPath)) {
  console.log(
    `skip: design system not found at ${designSystemDir}\n` +
      "Set DESIGN_SYSTEM_DIR to run the token parity check.",
  );
  process.exit(0);
}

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
  const css = readFileSync(file, "utf8");
  const values = new Map();
  for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    // Keep the first declaration (the base @theme block) so responsive
    // overrides later in the file do not create false drift.
    if (!values.has(match[1])) values.set(match[1], match[2].trim());
  }
  return values;
}

function normalize(value) {
  let text = String(value).trim().toLowerCase();

  // Hex -> rgb() so hex tokens and resolved rgb() tokens compare equally.
  const hex = text.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3 || raw.length === 4) {
      raw = raw
        .split("")
        .map((char) => char + char)
        .join("");
    }
    const r = Number.parseInt(raw.slice(0, 2), 16);
    const g = Number.parseInt(raw.slice(2, 4), 16);
    const b = Number.parseInt(raw.slice(4, 6), 16);
    return `rgb(${r} ${g} ${b})`;
  }

  // Normalise every rgb()/rgba() fragment, including those inside shadows.
  text = text.replace(/rgba?\(([^)]+)\)/g, (_, body) => {
    const parts = body.replace("/", " ").trim().split(/\s+/);
    const [r, g, b] = parts.slice(0, 3).map(Number);
    return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
  });

  text = text
    .replace(/(-?[\d.]+)px/g, (_, number) => String(Number(number)))
    .replace(/["']/g, "")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function pxFromRem(value) {
  const rem = value.match(/^(-?[\d.]+)rem$/);
  return rem ? String(Number(rem[1]) * 16) : value;
}

function comparable(value) {
  const normalized = normalize(value);
  return normalized.startsWith("rgb(") ? normalized : pxFromRem(normalized);
}

const resolved = JSON.parse(readFileSync(resolvedTokensPath, "utf8"));
const theme = resolved["agency-default-light"];
if (!theme) {
  console.error("error: agency-default-light theme missing from resolved tokens");
  process.exit(1);
}

const css = readCssVariables(storefrontTokensPath);
const mismatches = [];
const checked = [];

for (const [role, cssProperty] of Object.entries(MAP)) {
  const expected = theme[role];
  const actual = css.get(cssProperty);
  if (expected === undefined || actual === undefined) continue;

  const expectedValue = comparable(expected);
  const actualValue = comparable(actual);
  checked.push(cssProperty);

  if (expectedValue !== actualValue) {
    mismatches.push({
      role,
      cssProperty,
      expected: String(expected),
      actual,
    });
  }
}

if (mismatches.length > 0) {
  console.error(`design token drift detected (${mismatches.length}):`);
  for (const item of mismatches) {
    console.error(
      `  ${item.cssProperty.padEnd(32)} expected ${item.expected.padEnd(30)} got ${item.actual}`,
    );
  }
  console.error(
    "\nUpdate apps/storefront/app/tokens.css and packages/components/src/styles.css " +
      "to match the design-system release, or record an intentional deviation.",
  );
  process.exit(1);
}

console.log(
  `design tokens in sync: ${checked.length} roles match agency-default-light ` +
    `(${storefrontTokensPath}).`,
);
