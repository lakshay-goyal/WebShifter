---
id: faq
type: pattern
status: reference
version: 0.5.0
---
# FAQ section

Answer recurring purchase questions without hiding required information.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/faq-reference.html) · [Composition CSS](reference/faq.css)

## Content and anatomy

Section heading, supporting copy, a real support route and a disclosure group of genuine questions. Each summary is a question a shopper would ask; each answer states the policy or explains where the authoritative answer lives.

## Flow and state ownership

The reference uses native `<details>`/`<summary>`, so it works before scripts load. The adapter supplies approved policy copy and support destinations. Do not place price, stock, delivery estimate or the primary purchase action inside a collapsed panel.

## Failure and edge cases

Long questions, translated copy, multiple open panels, links inside answers and missing support hours must remain usable. Do not add an auto-opening panel that moves focus or covers content. If the platform cannot support a real disclosure, use a plain heading and text rather than a script-only imitation.

## Customize and adapt

Choose the accordion container variant that matches the surrounding region. Override semantic tokens before local spacing variables. Keep one container variant per page region. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Summaries are keyboard operable, wrap without clipping and expose open state natively. Links inside answers keep their own focus behaviour. Verify 320px, 200% text, long localised questions, both modes and the platform editor/runtime.

This reference does not imply a validated platform integration.

## Dependencies

- [Accordion](../../../components/content/accordion/Accordion%20-%20Component.md)
- [Link](../../../components/actions/link/Link%20-%20Component.md)

Figma: pending native capture after the next library import.

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
