// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { DERIVED_TOKENS } from "./derived-tokens";
import { directionStyle, type DesignDirection } from "./directions";

const read = (relative: string) =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function derivedDeclarations(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const value = match[2]!.replace(/\s+/g, " ").trim();
    if (value.includes("var(") && match[1] !== "--font-heading" && !(match[1]! in out)) out[match[1]!] = value;
  }
  return out;
}

const direction = (tokens: DesignDirection["tokens"]): DesignDirection => ({
  id: "test",
  name: "Test",
  summary: "",
  signature: {
    display_face: "",
    palette_roles: {},
    shape_language: "",
    motif: "",
    card_treatment: "",
    hero_scene: "",
    imagery_treatment: "",
  },
  tokens,
});

describe("design preview directions", () => {
  test("derived token map matches tokens.css and the components theme layer", () => {
    const tokens = read("../tokens.css").split("@layer base")[0]!;
    const components = read("../../../../packages/components/src/styles.css").match(/:root\s*\{([\s\S]*?)\n\}/)![1]!;
    expect({ ...DERIVED_TOKENS }).toEqual({
      ...derivedDeclarations(tokens),
      ...derivedDeclarations(components),
    });
  });

  test("a brand override re-declares the tokens components actually read", () => {
    const style = directionStyle(direction({ "--color-primary": "#ff3300" })) as Record<string, string>;
    expect(style["--color-primary"]).toBe("#ff3300");
    expect(style["--color-interactive"]).toBe("var(--color-primary)");
    expect(style["--color-focus"]).toBe("var(--color-interactive)");
    expect(style["--ui-primary"]).toBe(DERIVED_TOKENS["--ui-primary"]!);
    // Transitive: --ui-primary-hover reads --ui-primary and --color-interactive-hover.
    expect(style["--ui-primary-hover"]).toBe(DERIVED_TOKENS["--ui-primary-hover"]!);
    // Unrelated derived tokens stay with the root theme (and client-theme.css).
    expect(style["--ui-shadow-sm"]).toBeUndefined();
    expect(style["--ui-foreground"]).toBeUndefined();
  });

  test("direction tokens win over derived ones, and the starter stays untouched", () => {
    const style = directionStyle(direction({ "--color-primary": "#ff3300", "--ui-primary": "#000000" })) as Record<string, string>;
    expect(style["--ui-primary"]).toBe("#000000");
    expect(directionStyle(direction({}))).toEqual({});
  });

  test("a body-font change never resets the heading face", () => {
    const style = directionStyle(direction({ "--font-body": "Georgia, serif" })) as Record<string, string>;
    expect(style["--font-heading"]).toBeUndefined();
    expect(style["--ui-font-sans"]).toBe(DERIVED_TOKENS["--ui-font-sans"]!);
    expect(style["--type-paragraph-font"]).toBe("var(--font-body)");
  });
});
