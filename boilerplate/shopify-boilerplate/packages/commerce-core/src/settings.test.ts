import { expect, test } from "bun:test";
import { parseStoreSettings, settingsCss, SETTINGS_FIELDS } from "./settings";
test("admin settings round trip through the public parser", () => {
  const settings = parseStoreSettings({
    hero_title: "Fresh coffee",
    accent: "#125544",
    font: "serif",
    density: "compact",
    free_shipping_threshold: "75.00",
    hero_image: "https://cdn.shopify.com/coffee.png",
    sections: "hero,collections,products",
  });
  expect(settings.hero_title).toBe("Fresh coffee");
  expect(settingsCss(settings)["--color-primary"]).toBe("#125544");
  expect(settings.sections).toBe("hero,collections,products");
  expect(SETTINGS_FIELDS.length).toBeGreaterThan(10);
});
test("settings reject executable style/media, invalid thresholds and unknown properties", () => {
  for (const data of [
    { accent: "red;display:none" },
    { hero_image: "javascript:alert(1)" },
    { hero_link: "//evil.example" },
    { font: "url(https://evil)" },
    { free_shipping_threshold: "-1" },
    { sections: "hero,hero" },
    { unrecognized: "value" },
  ]) {
    expect(() => parseStoreSettings(data)).toThrow();
  }
});
test("empty optional content remains empty rather than inventing merchant claims", () => {
  expect(parseStoreSettings({}).announcement).toBe("");
  expect(parseStoreSettings({}).free_shipping_threshold).toBe("");
});

test("global Shopify protocol markets are not limited to an agency shortlist", () => {
  expect(parseStoreSettings({ country: "BR", language: "PT_BR" }).country).toBe(
    "BR",
  );
  expect(parseStoreSettings({ country: "ZA", language: "ZU" }).language).toBe(
    "ZU",
  );
});
