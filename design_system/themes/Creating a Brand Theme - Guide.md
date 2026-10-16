# Add a reusable brand theme

[Themes](Themes%20-%20Library.md) · [Contribution process](../governance/Adding%20and%20Improving%20Components%20-%20Contribution%20Guide.md)

1. Name the brand folder with a stable lowercase ID. Record its purpose and whether it is agency-wide, a demonstration, or approved for a specific client.
2. Create `light.tokens.json` with only the semantic overrides needed. Reuse primitives when possible; add new primitive values only when intentional.
3. Create `dark.tokens.json` if supporting dark mode. Pair action/on-action, text/surface, border/surface and status/subtle values. Dark inherits the shared default dark patch plus the brand’s light changes before brand-dark changes; verify inherited light exceptions carefully.
4. Register the files in `tokens/design-tokens.build.json`. The catalog reads the registered brands automatically after building.
5. Add a concise brand note with font licensing, visual direction, supported scripts, composition suggestions and known limitations.
6. Build, run static checks and browser tests, then manually inspect imagery, text enlargement and representative content. A palette checker cannot inspect all final content.
7. Release the theme and document which client projects adopt it.

A client-only brand should usually stay in the client repository and consume the central contracts. Promote it centrally only when ownership, reuse rights and agency intent are clear.
