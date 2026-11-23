# Role assignment

Read this when the evidence for a role is ambiguous or conflicting, and the first time you write
`design/brand.tokens.json` for a store.

Evidence labels are the PRD's: [V] verified on 2026-11-11, [U] unverified, [A] assumption, [R] recommendation;
source IDs resolve in `docs/PRD.md` Appendix A.

## What the toolkit gives you and what you decide

| Step | Done by | Why (PRD §13.2) |
|---|---|---|
| Reading computed styles, custom properties, fonts; screenshots | Toolkit snapshot | The model cannot read computed styles |
| Converting colour spaces, computing contrast | Toolkit (`tokens convert`, `tokens contrast`) | Arithmetic |
| Deciding which colour is "primary", which element is the canonical button, what the brand's personality is | You, from the data **and** the screenshots | Judgment about meaning |
| Choosing a fallback font stack | You, from `references/font-fallbacks.md`, with the reason recorded | Judgment constrained by a table |
| Checking the result is email-safe | Toolkit (`tokens check`) | Rules |

## Reading the snapshot

`roles` holds one record per role, page and width:

```json
{ "role": "primary_button", "page": "/products/house-blend", "width": 1280,
  "selector": "form[action*=\"/cart/add\"] button[type=\"submit\"] → button.product-form__submit.button",
  "count": 1,
  "styles": { "color": "rgb(255, 255, 255)", "background-color": "rgb(30, 58, 138)", "font-family": "Inter, \"Helvetica Neue\", Helvetica, Arial, sans-serif",
              "font-size": "16px", "font-weight": "600", "border-radius": "6px", "padding": "14px 28px", "effective-background-color": "rgb(30, 58, 138)" } }
```

- Roles: `page_background`, `body_text`, `h1`, `h2`, `h3`, `link`, `primary_button`, `secondary_button`, `header`,
  `footer`, `product_card`, `price`, `badge`, `input`.
- `selector` shows the heuristic that matched and the element it found. The heuristics can pick the wrong element;
  the screenshot is how you find out.
- `effective-background-color` is the first non-transparent background behind the element. When that background
  is itself translucent, `backdrop-color` is the opaque colour behind it — pass it to `tokens convert --on`.
- Sizes are computed px at that width. Use the 1280 px records for the email type scale.
- A record identical to one already recorded for an earlier page is not repeated, except for `primary_button`,
  which is recorded on every page where one was found. So a role missing on a later page means "same as before",
  not "absent" — unless it is missing everywhere.
- `custom_properties` lists `:root` and `body` custom properties with their values. `fonts` lists the font faces
  the page declared and whether each loaded.

## Platform readers

When `platform.value` is known, theme custom properties map to roles. They are hints: reader output must agree with
computed styles to gain `high` confidence, because third-party themes differ (PRD §13.3).

| Platform | Custom properties | Reads as | Evidence |
|---|---|---|---|
| Shopify, Dawn family | `--color-button`, `--color-foreground`, `--font-heading-family`, `--buttons-radius` | Button fill, text colour, heading font, button radius. Colours are comma-separated RGB triplets (`30, 58, 138`) — `tokens convert "30, 58, 138"` accepts them | [V][DT-9] |
| Shopify, Dawn before v10 | `--color-base-*` naming | Same roles under the older names | [V][DT-9] |
| WordPress block themes | `--wp--preset--color--*`, `--wp--preset--font-family--*` | A palette and font list; the names (`primary`, `contrast`, `base`…) are the theme author's and do not by themselves say which is the button colour | [V][DT-11]; the caveat about names is [U] |

Record agreement in `corroborated_by`, for example `"corroborated_by": ["--color-button"]`.

## Deciding each role

| Role → brand token | Primary evidence | Corroboration | If they disagree |
|---|---|---|---|
| Page surface → `color.surface.page` | `page_background` on the home page | Screenshot | A hero or section colour is not the page surface; use the colour behind ordinary text |
| Body text → `color.text.body` | `body_text` colour | A text custom property; screenshot | Prefer the paragraph colour on policy or about pages over a hero paragraph |
| Headings → `color.text.heading` | `h1`/`h2` colour | — | If headings differ by page, use the most frequent |
| Primary action → `color.action.primary` (+ its text colour) | `primary_button` fill and text on the **product page** (the purchase button) | A matching custom property; the same fill on other calls to action | Prefer the product-page purchase button; note the variation in `extraction-notes.md` |
| Accent → `color.accent.*` | `badge` background; sale labels, highlights | Seen more than once | A colour used once is not an accent; leave it out |
| Borders → `color.border.*` | `border` of `product_card`, `input` | Screenshot | — |
| Fonts → `font.heading`, `font.body` | `font-family` of `h1`–`h2` and of paragraphs: the **first** family in the computed stack | `fonts` shows that face with status `loaded` | A face that is declared but did not load is still the brand's choice; record that it did not load |
| Type scale → `size.*` | Computed sizes of `h1`, `h2`, `h3`, body, small at 1280 px | 390 px records for small screens | A hero lead paragraph is not body size: body is the size of ordinary paragraphs |
| Weights, line height → `weight.*`, `lineHeight.*` | Computed values on the same elements | — | — |
| Radius → `radius.button`, `radius.card` | `border-radius` of `primary_button`, `product_card`, `input` | A radius custom property; screenshot | A pill (`999px`, `50%`) is recorded as found; the email cap is applied later |
| Button → `button.*` | Padding, radius, weight, text transform, letter spacing of the primary button | — | — |
| Logo → `logo.*` | `logo_candidates` in this order: header image or inline SVG; then JSON-LD logo; then touch icon | Dimensions; legibility on light and on dark | See "Logo" below |
| Imagery, layout → `imagery.*`, `layout.*` | Screenshots; `site/analysis-notes.md` | — | — |
| Personality → `personality` | Three to five adjectives, each tied to something visible | — | An adjective with no visible support is dropped |

## Tie-break rules

1. **Supplied beats found.** A supplied design system or brand guide wins over anything on the site (FR-12). Record
   the site's value and the conflict in `extraction-notes.md`; the token gets `source: "supplied"`.
2. **Computed beats declared.** A computed style on a visible element outranks a custom property nobody can be
   seen using. A custom property alone is `source: "custom_property"`.
3. **The purchase button beats other buttons.** Then the most frequent call-to-action style across pages.
4. **Data beats impression, impression vetoes data.** Take values from `roles`, never from eyeballing a
   screenshot — but if the screenshot shows the heuristic picked the wrong element (a cookie banner's button, a
   newsletter popup), discard that record and say so in the notes.
5. **Desktop for sizes.** Email sizes come from the 1280 px records (PRD §13.5).
6. **When two candidates remain and nothing separates them**, pick the one on the page nearer to purchase
   (product > collection > home), set confidence one step lower, and list the question for the operator.

## Confidence

PRD §13.4:

| Confidence | When |
|---|---|
| `high` | A computed value corroborated by a second signal — or a supplied value |
| `medium` | A single computed signal |
| `low` | Inferred from a screenshot or static CSS |
| `default` | Nothing found; the value comes from `assets/default-email-tokens.json` |

`tokens check` warns when a token is `high` without `corroborated_by` and without `source: "supplied"` (TOK-20).

## Writing `brand.tokens.json`

Design Tokens format (2025.10) [V][DT-14]: `$value`, `$type`, `$description`, `$extensions`; provenance under
`$extensions["dev.emailkit"]`. The file itself declares its schema:

```json
{
  "$extensions": { "dev.emailkit": { "schema": "urn:emailkit:brand-tokens", "schema_version": "1-0-0" } },
  "color": {
    "action": {
      "primary": {
        "$type": "color",
        "$value": { "colorSpace": "srgb", "components": [0.118, 0.227, 0.541], "hex": "#1e3a8a" },
        "$extensions": { "dev.emailkit": { "source": "computed", "selector": "button.product-form__submit",
          "page": "/products/house-blend", "confidence": "high", "corroborated_by": ["--color-button"] } }
      }
    }
  },
  "font": {
    "body": { "$type": "fontFamily", "$value": ["Inter", "sans-serif"],
      "$extensions": { "dev.emailkit": { "source": "computed", "selector": "main p", "page": "/pages/about",
        "confidence": "high", "corroborated_by": ["fonts: Inter loaded", "--font-body-family"] } } }
  },
  "radius": { "button": { "$type": "dimension", "$value": { "value": 6, "unit": "px" },
    "$extensions": { "dev.emailkit": { "source": "computed", "selector": "button.product-form__submit",
      "page": "/products/house-blend", "confidence": "high", "corroborated_by": ["--buttons-radius"] } } } }
}
```

- A colour `$value` is exactly what `tokens convert` prints as "brand token $value". Brand tokens keep the website's
  own units (`rem` is fine here); only the email file must be px and hex.
- Token groups (PRD §13.4): `color` (surface, text, action, accent, border, feedback), `font` (heading, body, mono),
  `size`, `weight`, `lineHeight`, `radius`, `space`, `border`, `button` (fill, text, radius, padding, weight,
  transform), `logo` (variants, dimensions, clear background), `imagery`, `layout`, `personality`.
- Every brand token that an email token names in `derived_from` must exist here, at that dot path (TOK-05).
- Write only what you found or were given. A role with no evidence has no brand token; its email token is a default.

## Logo

- Take the header candidate first. Use a candidate only if its `file` exists under `site/assets/`.
- Email needs a raster file with explicit dimensions (PRD §13.5). If the only candidate is an SVG (`format: "svg"`),
  rasterise it — see the failure table in `SKILL.md`.
- Look at the logo on the light and on the dark surface in `token-preview.png`. A transparent logo with dark
  artwork disappears on a dark surface: record `darkSafe: false` and follow `references/dark-mode.md`.
- A touch icon or favicon is a last resort, `confidence: "low"`, and a question for the operator.
- No candidate at all: leave the logo tokens at their defaults (templates show the business name as text) and ask
  the operator for a logo file. Never fetch or generate one.
