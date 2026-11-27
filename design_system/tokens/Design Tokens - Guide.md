# Token source and naming

[Home](../Design%20System%20-%20Home.md) · [Theme cookbook](../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md)

A token is a named reusable value. This vault implements a documented subset of the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/), a Community Group report, for portable JSON exchange. It is not a complete implementation of every DTCG feature.

| Layer | File | Example |
| --- | --- | --- |
| Primitive values | [primitives.tokens.json](primitive-design.tokens.json) | `palette.green`, `space.4` |
| Semantic roles | [semantic.tokens.json](semantic-design.tokens.json) | `semantic.color.action → {palette.green}` |
| Brand/mode patch | [Themes](../themes/Themes%20-%20Library.md) | Overrides selected semantic roles |
| Component roles | [Component token JSON](component-design.tokens.json) and local variables | `--ss-button-radius` fallback to `--ss-radius-control` |

The CSS name is `--ss-` plus the token path with hyphens. The `semantic.` prefix is removed: `semantic.color.action` becomes `--ss-color-action`. Primitive names stay intact: `palette.green` becomes `--ss-palette-green`. Aliases remain `var(...)` in CSS so palette changes propagate. Declare overrides on the document root; inherited alias values may already have resolved before a descendant override.

Art-direction tiers (display type, shape, illustration, texture, rotation, motion personality) are described in [expressive token tiers](Expressive%20Token%20Tiers%20-%20Guide.md).

## Supported build subset

Explicit types on concrete tokens, full-value `{path.to.token}` aliases, sRGB colors with numeric channels and alpha, px/rem dimensions, ms/s durations, font families, font weights, numbers, cubic Bézier curves and one shadow object. Files are merged by the local configuration; cross-file aliases resolve against that merged set.

The builder deliberately rejects unknown types, invalid alias targets, cycles and name collisions. It does not implement `$extends`, JSON Pointer references, group type inheritance, composite sub-value aliases, gradient/stroke/typography composites, multiple-shadow arrays or the DTCG resolver module. Expand the implementation and validator before using those features. Do not describe the local merge convention as a DTCG standard theme format.

## Build and consume

```sh
python3 tools/build.py
python3 tools/validate.py
```

Generated files: [CSS variables](../assets/design-tokens.generated.css), [resolved snapshots](resolved-design-tokens.generated.json), import bundle, compiled Tailwind CSS bundle, browser catalog data, source registry and WordPress theme mapping. `design-tokens.build.json` names brands, densities and build-time breakpoint metadata. Do not edit generated outputs directly.

Components should consume semantic roles; add a component token only when independent customization is useful. Layout constants such as `display:grid` and intrinsic aspect-ratio composition rules belong in component CSS. Every possible CSS property does not need a global token.
