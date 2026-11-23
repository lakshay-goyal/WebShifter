# Customization cookbook

[Themes](Themes%20-%20Library.md) · [Token map](../tokens/Design%20Tokens%20-%20Guide.md)

Choose the narrowest useful customization scope: project theme for brand-wide decisions, local component variables for one unit, and a named composition variant for structure. Avoid changing the canonical vault for a single client exception.

## Change the whole identity

Copy a theme folder into the central vault only for an approved reusable theme, or create the patch in the client project. JSON remains the value authority. For example:

```json
{
  "semantic": {
    "color": {
      "action": { "$type": "color", "$value": { "colorSpace": "srgb", "components": [0.2, 0.15, 0.5], "alpha": 1 } },
      "on-action": { "$value": "{palette.white}" }
    },
    "radius": { "control": { "$type": "dimension", "$value": { "value": 0.25, "unit": "rem" } } }
  }
}
```

Register a reusable brand’s light/dark files in `tokens/design-tokens.build.json`, rebuild, then validate. For a client-only patch, use the project’s token pipeline or commit a documented CSS override as its authoritative project theme. Do not maintain conflicting JSON and CSS values by hand.

## Fast project overrides

Load the project stylesheet **after** the flattened system bundle. Use matching or greater selector specificity than the generated root theme rules:

```css
:root[data-brand="agency-default"] {
  --ss-font-body: "Client Sans", system-ui, sans-serif;
  --ss-font-heading: "Client Display", Georgia, serif;
  --ss-type-body: 1rem;
  --ss-leading-body: 1.6;
  --ss-color-action: #332680;
  --ss-color-action-hover: #25195f;
  --ss-color-on-action: #ffffff;
  --ss-color-focus: #332680;
  --ss-radius-control: 0.25rem;
  --ss-radius-card: 1rem;
  --ss-border-thin: 1px;
  --ss-layout-gap: 1.5rem;
  --ss-control-height: 2.75rem;
}
:root[data-brand="agency-default"][data-mode="dark"] {
  --ss-color-action: #c6baff;
  --ss-color-action-hover: #dfd8ff;
  --ss-color-on-action: #171226;
  --ss-color-focus: #c6baff;
}
```

Declaring a font family does not download the font: add licensed `@font-face` files in the client adapter. Root-level semantic overrides propagate consistently. A descendant changing only a primitive does not necessarily recompute inherited semantic aliases.

## Change one component

```css
.client-purchase-panel .ss-button {
  --ss-button-radius: 999rem;
  --ss-button-padding-x: 2rem;
  min-block-size: 3rem;
  letter-spacing: 0.01em;
}
.client-editorial-card {
  --ss-card-padding: 2rem;
  --ss-card-radius: 0;
  --ss-card-shadow: var(--ss-shadow-raised);
}
```

Use the component’s customization table for known hooks. For any other CSS property, override its stable namespaced class in a project stylesheet. Properties such as display, alignment, aspect ratio and text decoration remain ordinary editable CSS; changing them can alter the component contract, so document and verify the result.

## Change composition

Create a named pattern variant when changing slot order, image position, content priority or responsive structure. Keep DOM reading order meaningful. Do not style a product card into a purchase form without defining the new behavior and dependencies.

## Review every theme change

Check foreground/background pairs, hover and focus, disabled wording, long copy, image crops, control sizes, dark mode and reduced motion. [The catalog](../previews/index.html) offers temporary live controls and CSS export; it does not save changes into source JSON. Promote chosen values deliberately, then rebuild.
