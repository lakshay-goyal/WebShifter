---
type: router
status: reference
version: 0.5.0
---
# Industry archetypes

An **archetype** is an industry starting brief. It sits above themes and composition recipes: it picks a token preset (a theme plus named overrides), lays out a section blueprint for each page type, and sets the imagery brief, copy tone, art-direction references, accessibility notes and anti-patterns for one industry. Agents use it to start a client build from a point of view, not from a neutral template.

An archetype is a starting point, not client truth. Client research, approved brand assets, verified facts and the moodboard override it. Record every departure in the project.

## How agents pick one

1. Run `python3 tools/find.py <industry or product word>` (for example `office chairs`, `sparkling water`, `skincare`). Archetype IDs and aliases are indexed beside components, so a query with no component match should return the nearest archetype.
2. Read the archetype's `archetype.json` (machine contract, validated by [the schema](archetype.schema.json)), then its brief.
3. Apply `tokenPreset.theme`, then make the listed overrides in the **project** theme. Do not edit the shared themes.
4. Build each page from `pages.<type>` in order. `uses` lists design-system IDs. `bespoke:<name>` marks a section the client project builds itself, against the contract given in the brief.
5. Map the home sections to kit families through `compositionRecipe.kitSections`. These reuse the Shopify kit's composition recipes (`boilerplate/shopify-boilerplate/packages/components/contracts/composition-recipes.json`, a sibling repository in the monorepo) and the same family/variant names; WordPress mirrors them. A `null` kit means the section has no kit family yet: build it from the new primitives or as a bespoke section.
6. Re-crawl every reference URL before citing it.

## Archetypes

| ID | Brief | Preset theme | Recipe | Expressiveness |
| --- | --- | --- | --- | --- |
| `furniture` | [Furniture and office seating](furniture/Furniture%20-%20Archetype.md) | [furniture-warm](../themes/furniture-warm/furniture-warm-light.tokens.json) | restrained-editorial | signature |
| `beverage` | [Beverage and functional drinks](beverage/Beverage%20-%20Archetype.md) | [bold-dtc](../themes/bold-dtc/bold-dtc-light.tokens.json) | playful-campaign | signature |
| `beauty` | [Beauty and skincare](beauty/Beauty%20-%20Archetype.md) | [playful-pop](../themes/playful-pop/playful-pop-light.tokens.json) | restrained-editorial | expressive |
| `apparel` | [Apparel and fashion](apparel/Apparel%20-%20Archetype.md) | [editorial](../themes/editorial/Editorial%20-%20Theme.md) | fashion-story | signature |

## Adding an archetype

Create `archetypes/<id>/archetype.json` that validates against [archetype.schema.json](archetype.schema.json), and a `<Title> - Archetype.md` brief. Every `uses` entry must be a catalog ID or `bespoke:<name>`. Every `kitSections` family and variant must exist in the kit contracts. Cite 2–3 real reference sites that agents can re-verify. Keep client names and personal data out: archetypes are shared agency knowledge.
