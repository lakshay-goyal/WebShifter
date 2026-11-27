import { expect, test } from "bun:test";
import { parseStoreSettings, settingsCss, settingsFontIds, SETTINGS_FIELDS } from "./settings";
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

test("display and body fonts come from the self-hosted registry", () => {
  const settings = parseStoreSettings({ font_display: "anton", font_body: "dm-sans" });
  const css = settingsCss(settings);
  expect(css["--font-heading"]).toStartWith('"Anton"');
  expect(css["--font-body"]).toStartWith('"DM Sans"');
  expect(settingsFontIds(settings)).toEqual(["anton", "dm-sans"]);
  expect(() => parseStoreSettings({ font_body: "anton" })).toThrow(/font_body/);
  expect(() => parseStoreSettings({ font_display: "Comic Sans" })).toThrow();
});

test("default fonts emit no inline override so the token Inter stack applies", () => {
  const css = settingsCss(parseStoreSettings({}));
  expect(css["--font-body"]).toBeUndefined();
  expect(css["--font-heading"]).toBeUndefined();
  const displayOnly = settingsCss(parseStoreSettings({ font_display: "shrikhand" }));
  expect(displayOnly["--font-body"]).toBeUndefined();
  expect(displayOnly["--font-heading"]).toStartWith('"Shrikhand"');
  // A new body font alone never pins the heading: an inline --font-heading on
  // <html> would override the client's signature heading face.
  const bodyOnly = settingsCss(parseStoreSettings({ font_body: "fraunces" }));
  expect(bodyOnly["--font-body"]).toStartWith('"Fraunces"');
  expect(bodyOnly["--font-heading"]).toBeUndefined();
});

test("the retired font key migrates without being re-emitted", () => {
  const serif = parseStoreSettings({ font: "serif" });
  expect(serif.font_display).toBe("system-serif");
  expect(serif.font_body).toBe("system-serif");
  expect("font" in serif).toBe(false);
  expect(parseStoreSettings({ font: "sans-serif" }).font_body).toBe("inter");
  expect(
    parseStoreSettings({ font: "monospace", font_display: "anton" }).font_display,
  ).toBe("anton");
  expect(parseStoreSettings({ font: "" }).font_body).toBe("inter");
});

test("global Shopify protocol markets are not limited to an agency shortlist", () => {
  expect(parseStoreSettings({ country: "BR", language: "PT_BR" }).country).toBe(
    "BR",
  );
  expect(parseStoreSettings({ country: "ZA", language: "ZU" }).language).toBe(
    "ZU",
  );
});
