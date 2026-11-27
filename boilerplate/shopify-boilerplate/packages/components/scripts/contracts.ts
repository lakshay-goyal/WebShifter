import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { ProductGrid, type ProductGridProps } from "../src/patterns/product-grid";
const contract = JSON.parse(readFileSync(new URL("../contracts/commerce-ui.json", import.meta.url), "utf8"));
const root = resolve(import.meta.dir, "..");
const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const file = program.getSourceFile(resolve(root, "src/patterns/hero.tsx"))!;
for (const [name, expected] of [["HeroVariant", contract.hero.layouts], ["HeroTone", contract.hero.tones], ["HeroHeadingTag", contract.hero.heading_elements], ["HeroMediaPosition", contract.hero.media_positions]] as const) {
  const node = file.statements.find(n => ts.isTypeAliasDeclaration(n) && n.name.text === name)!;
  assert(node, `Missing exported contract ${name}`);
  const type = checker.getTypeAtLocation(node);
  const values = (type.isUnion() ? type.types : [type]).map(t => t.isStringLiteral() ? t.value : undefined);
  assert.deepEqual(values.sort(), [...expected].sort(), `${name} drift`);
}
for (const [family, definition] of Object.entries(contract.families) as [string, { react_source: string; react_type: string; variants: string[] }][]) {
  const source = program.getSourceFile(resolve(root, "src/patterns", definition.react_source));
  assert(source, `Missing ${family} source`);
  const node = source.statements.find(n => ts.isTypeAliasDeclaration(n) && n.name.text === definition.react_type);
  assert(node, `Missing ${family} contract ${definition.react_type}`);
  const type = checker.getTypeAtLocation(node);
  const values = (type.isUnion() ? type.types : [type]).map(t => t.isStringLiteral() ? t.value : undefined);
  assert.deepEqual(values.sort(), [...definition.variants].sort(), `${family} variant drift`);
}
const recipes = JSON.parse(readFileSync(new URL("../contracts/composition-recipes.json", import.meta.url), "utf8"));
for (const recipe of recipes.recipes) {
  assert(recipe.non_color_decisions.length >= 2, `${recipe.id} needs non-color art direction`);
  const ids = new Set<string>();
  for (const section of recipe.sections) {
    assert(!ids.has(section.id), `${recipe.id} repeats section ID ${section.id}`);
    ids.add(section.id);
    const variants = section.family === "hero"
      ? contract.hero.layouts
      : section.family === "product_grid"
        ? ["grid", "rail"]
        : contract.families[section.family]?.variants;
    assert(variants?.includes(section.variant), `${recipe.id}/${section.id} has unsupported ${section.family}/${section.variant}`);
    assert(section.content.length > 0, `${recipe.id}/${section.id} needs a content/data contract`);
  }
}
// The WordPress twin lives beside this repo in the agency monorepo: boilerplate/wordpress-boilerplate.
// A missing peer FAILS in CI for the template (client repos and local runs warn); override with
// PEER_BOILERPLATE_DIR, or DESIGN_SYSTEM_PARITY=optional|required.
const peerRoot = process.env.PEER_BOILERPLATE_DIR ?? resolve(root, "../../../wordpress-boilerplate");
const peer = resolve(peerRoot, "modules/components/contracts/commerce-ui.json");
const peerRecipes = resolve(peerRoot, "modules/components/contracts/composition-recipes.json");
const clientRepo = (() => {
  try { const id = JSON.parse(readFileSync(resolve(root, "../../context/project.json"), "utf8")).client_id; return Boolean(id) && id !== "shopify-template"; } catch { return false; }
})();
const parityMode = process.env.DESIGN_SYSTEM_PARITY;
const peerRequired = parityMode === "required" || (parityMode !== "optional" && process.env.CI === "true" && !clientRepo);
if (existsSync(peer) && existsSync(peerRecipes)) {
  assert.deepEqual(JSON.parse(readFileSync(peerRecipes, "utf8")), recipes, "Cross-platform composition recipe drift");
  assert.deepEqual(JSON.parse(readFileSync(peer, "utf8")), contract, "Cross-platform intent contract drift");
  console.log(`Cross-platform contracts match ${peerRoot}.`);
} else if (peerRequired) {
  throw new Error(`WordPress peer contracts not found under ${peerRoot} (CI=true in the agency template). Set PEER_BOILERPLATE_DIR or DESIGN_SYSTEM_PARITY=optional.`);
} else {
  console.warn(`warning: WordPress peer contracts not found under ${peerRoot}; cross-platform drift check skipped.`);
}
const render = (props: ProductGridProps) => renderToStaticMarkup(createElement(ProductGrid, props));
const loading = render({ items: [], loading: true, loadingCount: 99, loadingLabel: "Fetching fixture", error: "Must be hidden" });
assert.equal((loading.match(/data-slot="product-grid-skeleton"/g) || []).length, 12);
assert(loading.includes('aria-busy="true"') && loading.includes("Fetching fixture") && !loading.includes("Must be hidden"));
const error = render({ items: [], error: "Request failed", empty: "No products" });
assert(error.includes("Request failed") && !error.includes("No products"));
assert(render({ items: [], empty: "No products" }).includes('data-state="empty"'));
assert(render({ items: ["Available product"] }).includes('data-state="ready"'));
console.log("Hero type contracts and ProductGrid state precedence/bounds passed.");
