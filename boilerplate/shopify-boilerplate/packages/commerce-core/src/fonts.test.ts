import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  FONT_REGISTRY,
  fontFaceCss,
  fontIdsFor,
  fontPreloads,
  fontStack,
} from "./fonts";

const publicDir = resolve(import.meta.dir, "../../../apps/storefront/public");

test("every registered file ships as woff2 with an OFL licence beside it", () => {
  for (const font of FONT_REGISTRY) {
    if (font.license === "system") {
      expect(font.file).toBeUndefined();
      continue;
    }
    expect(font.file).toMatch(/^\/fonts\/[a-z0-9-]+\/[a-z0-9-]+\.woff2$/);
    const file = resolve(publicDir, `.${font.file}`);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(0, 4).toString("latin1")).toBe("wOF2");
    const licence = resolve(file, "../LICENSE");
    expect(readFileSync(licence, "utf8")).toContain("SIL Open Font License, Version 1.1");
  }
});

test("stacks always end in a generic family and faces swap", () => {
  for (const font of FONT_REGISTRY) {
    expect(fontStack(font.id)).toMatch(/(sans-serif|serif|monospace)$/);
  }
  const css = fontFaceCss(["anton", "anton", "system-serif", "inter"]);
  expect(css.match(/@font-face/g)?.length).toBe(2);
  expect(css).toContain("font-display:swap");
  expect(fontPreloads(["system-sans"])).toEqual([]);
  expect(fontPreloads(["fraunces"])[0]).toMatchObject({
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
});

test("display-only faces are not offered as body text", () => {
  expect(fontIdsFor("display")).toContain("anton");
  expect(fontIdsFor("body")).not.toContain("anton");
  expect(fontIdsFor("body")).not.toContain("shrikhand");
  expect(() => fontStack("nope")).toThrow();
});
