// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";

import { SAMPLE_PRODUCTS } from "~/design-preview/sample-data";

import { ProductCard, productCardToneStyle } from "./ProductCard";

describe("ProductCard colour-block tones", () => {
  test("a dark tone re-points every ink token the Price component reads", () => {
    expect(productCardToneStyle("#1b1b3a")).toMatchObject({
      "--ui-foreground": "#ffffff",
      "--ui-card-foreground": "#ffffff",
      "--ui-muted-foreground": "#ffffff",
      color: "#ffffff",
      background: "#1b1b3a",
    });
    expect(productCardToneStyle("#ffd966")).toMatchObject({ "--ui-foreground": "#111111" });
  });

  test("the rendered card carries the tone ink inline", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ProductCard product={SAMPLE_PRODUCTS[1]!} tone="#1b1b3a" />
      </MemoryRouter>,
    );
    expect(html).toContain("--ui-foreground:#ffffff");
    expect(html).toContain("--ui-muted-foreground:#ffffff");
  });
});
