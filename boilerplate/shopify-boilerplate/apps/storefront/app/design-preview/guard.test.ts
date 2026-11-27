// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";

import { DESIGN_DIRECTIONS, resolveDirection, SIGNATURE_AXES } from "./directions";
import { DESIGN_PREVIEW_HEADERS, isDesignPreviewEnabled, parseDesignPreviewPage } from "./guard";
import { SAMPLE_COLLECTIONS, SAMPLE_PRODUCTS } from "./sample-data";

describe("design preview guard", () => {
  test("is available in development and hidden in production without the flag", () => {
    expect(isDesignPreviewEnabled({}, "development")).toBe(true);
    expect(isDesignPreviewEnabled(undefined, undefined)).toBe(true);
    expect(isDesignPreviewEnabled({}, "production")).toBe(false);
    expect(isDesignPreviewEnabled({ DESIGN_PREVIEW: "1" }, "production")).toBe(true);
    expect(isDesignPreviewEnabled({ DESIGN_PREVIEW: "0" }, "development")).toBe(false);
  });

  test("is always noindex and uncached", () => {
    expect(DESIGN_PREVIEW_HEADERS["X-Robots-Tag"]).toContain("noindex");
    expect(DESIGN_PREVIEW_HEADERS["Cache-Control"]).toBe("no-store");
  });

  test("falls back to safe page and direction values", () => {
    expect(parseDesignPreviewPage("pdp")).toBe("pdp");
    expect(parseDesignPreviewPage("../admin")).toBe("all");
    expect(resolveDirection("missing").id).toBe(DESIGN_DIRECTIONS[0]!.id);
  });

  test("directions name every signature axis and sample data is labelled", () => {
    for (const direction of DESIGN_DIRECTIONS) {
      for (const axis of SIGNATURE_AXES) expect(direction.signature[axis]).toBeTruthy();
    }
    for (const item of [...SAMPLE_PRODUCTS, ...SAMPLE_COLLECTIONS]) expect(item.title).toContain("Sample");
  });
});
