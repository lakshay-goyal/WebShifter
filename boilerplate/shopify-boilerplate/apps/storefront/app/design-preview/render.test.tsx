// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";

import { envContext } from "~/lib/env";
import DesignPreviewRoute, { loader } from "~/routes/design-preview";

function render(page: "all" | "home" | "pdp") {
  const props = { loaderData: { directionId: "starter", page } } as never;
  return renderToStaticMarkup(
    <MemoryRouter>
      <DesignPreviewRoute {...(props as object as Parameters<typeof DesignPreviewRoute>[0])} />
    </MemoryRouter>,
  );
}

describe("design preview route", () => {
  test("renders hero, collection grid, product cards, PDP and cart with sample labels", () => {
    const html = render("all");
    for (const marker of [
      "SAMPLE data",
      "Sample hero",
      "Sample collections",
      "Sample products",
      "product-card",
      "preview-pdp",
      "Sample cart summary",
      'data-signature="hero-scene"',
    ]) {
      expect(html).toContain(marker);
    }
    expect(render("pdp")).not.toContain("Sample collections");
    expect(render("home")).not.toContain("preview-pdp");
  });

  test("loader 404s in production without the flag", () => {
    const context = { get: (key: unknown) => (key === envContext ? {} : undefined) };
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect(() =>
        loader({ context, request: new Request("https://x.test/design-preview") } as never),
      ).toThrow();
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});
