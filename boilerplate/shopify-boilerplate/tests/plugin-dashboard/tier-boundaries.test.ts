/**
 * Plugin tier boundaries (static import scan). A client gets exactly one tier, so:
 * - engines (features/*-engine), premium plugins and shared infrastructure never import one-time-only code;
 * - engines, one-time plugins and shared infrastructure never import premium-only code;
 * - shared code reaches tier code only through lib/optional-plugin-hooks.server.ts (import.meta.glob), which is
 *   not a static import and is therefore not scanned;
 * - every file a tier prunes (.agents/harness/scaffold.py ONE_TIME_ONLY / PREMIUM_ONLY) is only imported by files
 *   pruned with it, so each tier's client still resolves every import.
 */
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const features = "apps/admin/app/features/";
const ONE_TIME_FOLDERS = ["email-marketing", "whatsapp-support", "pinterest-agent"].map((f) => `${features}${f}/`);
/** Files the scaffold rewrites per tier; shared code may import them because the other tier gets a stub. */
const TIER_SWITCH = new Map([
  ["scripts/dashboard-preview/premium-pages.tsx", "premium"],
  ["scripts/dashboard-preview/one-time-pages.tsx", "one-time"],
  ["scripts/dashboard-preview/one-time-seed.ts", "one-time"],
]);

function pruneList(name: string): string[] {
  const path = join(root, ".agents/harness/scaffold.py");
  if (!existsSync(path)) return [];
  const block = readFileSync(path, "utf8").match(new RegExp(`^${name} = \\(([\\s\\S]*?)^\\)`, "m"));
  return block ? [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
}
const ONE_TIME_ONLY = pruneList("ONE_TIME_ONLY");
const PREMIUM_ONLY = pruneList("PREMIUM_ONLY");
const listed = (rel: string, list: string[]) => list.some((p) => rel === p || (p.endsWith("/") && rel.startsWith(p)));

type Layer = "one-time" | "premium" | "engine" | "shared";
function layerOf(rel: string): Layer {
  if (TIER_SWITCH.has(rel)) return TIER_SWITCH.get(rel) as Layer;
  if (ONE_TIME_FOLDERS.some((f) => rel.startsWith(f)) || listed(rel, ONE_TIME_ONLY)) return "one-time";
  if (/^apps\/admin\/app\/features\/[^/]+-premium\//.test(rel) || listed(rel, PREMIUM_ONLY)) return "premium";
  if (/^apps\/admin\/app\/features\/[^/]+-engine\//.test(rel)) return "engine";
  return "shared";
}
/** Layers each layer may statically import. */
const ALLOWED: Record<Layer, Layer[]> = {
  shared: ["shared", "engine"],
  engine: ["shared", "engine"],
  "one-time": ["shared", "engine", "one-time"],
  premium: ["shared", "engine", "premium"],
};

function sourceFiles(dir: string): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name === "build" || name.startsWith(".")) continue;
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(tsx?|mts|mjs|js)$/.test(name)) out.push(rel);
  }
  return out;
}
const IMPORT = /(?:^|[\s;])(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|(?:^|[\s;(])import\s*\(\s*["']([^"']+)["']\s*\)|^\s*import\s+["']([^"']+)["']/gm;
function resolveImport(from: string, specifier: string): string | null {
  const base = normalize(join(dirname(from), specifier));
  for (const ext of ["", ".ts", ".tsx", ".mts", ".mjs", ".js", ".d.mts", "/index.ts", "/index.tsx"]) {
    const candidate = base + ext;
    if (existsSync(join(root, candidate)) && statSync(join(root, candidate)).isFile()) return candidate;
  }
  return base;
}
const files = [...sourceFiles("apps/admin/app"), ...sourceFiles("scripts")];
const edges = files.flatMap((file) => {
  const text = readFileSync(join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return [...text.matchAll(IMPORT)]
    .map((m) => m[1] ?? m[2] ?? m[3])
    .filter((s) => s.startsWith("."))
    .map((s) => ({ file, target: relative(root, join(root, resolveImport(file, s)!)) }));
});

test("the scan sees the import graph", () => {
  expect(files.length).toBeGreaterThan(100);
  expect(edges.length).toBeGreaterThan(300);
});

test("no layer imports a tier it must not depend on", () => {
  const violations = edges
    .filter(({ file, target }) => !TIER_SWITCH.has(target) && !ALLOWED[layerOf(file)].includes(layerOf(target)))
    .map(({ file, target }) => `${file} (${layerOf(file)}) -> ${target} (${layerOf(target)})`);
  expect(violations).toEqual([]);
});

test("every pruned file is imported only by files pruned with it", () => {
  const violations: string[] = [];
  for (const [list, name] of [[ONE_TIME_ONLY, "ONE_TIME_ONLY"], [PREMIUM_ONLY, "PREMIUM_ONLY"]] as const)
    for (const { file, target } of edges)
      if (listed(target, list) && !listed(file, list) && !TIER_SWITCH.has(file))
        violations.push(`${name}: ${file} -> ${target}`);
  expect(violations).toEqual([]);
});

test("every one-time and premium plugin file is pruned from the other tier", () => {
  if (!existsSync(join(root, ".agents/harness/scaffold.py"))) return; // Not a template checkout.
  const unpruned = files.filter(
    (file) =>
      !TIER_SWITCH.has(file) &&
      ((layerOf(file) === "one-time" && !listed(file, ONE_TIME_ONLY)) ||
        (layerOf(file) === "premium" && !listed(file, PREMIUM_ONLY))),
  );
  expect(unpruned).toEqual([]);
});
