# Tier layouts

Source: PRD §12.4 (tier constraints and budgets), §14.3 (theme indirection), §14.7
(assets). Read this at step 4 of the procedure, before filling the skeleton, and when
lint reports S-01 or a TIER- finding. The tier of an email is decided in the plan
(`plan/email-plan.json` → `emails.<email_id>.presentation_tier`); this skill never
changes it.

## Constraints per tier (PRD §12.4)

| Constraint | T1 | T2 | T3 | T4 |
|---|---|---|---|---|
| Layout | Single column | Single column, optional two-column product row | Single column with multi-column modules that stack | Single column, left-aligned text |
| Header | Small logo or wordmark | Logo, optional hero | Logo, hero | None or text wordmark |
| Images | Logo only; optional order item thumbnails | Up to 3 | Up to 8 | None (optional signature) |
| Calls to action | 1 primary | 1 primary, 1 secondary | 1 primary, up to 3 secondary | 1 text link or "just reply" |
| Motion | None | Optional single animated GIF with static first frame | Optional GIF; CSS enhancement for Apple Mail | None |
| Promotional blocks | Prohibited | Allowed | Allowed | Allowed in prose |
| Compiled HTML budget | 40 KB | 70 KB | 90 KB | 20 KB |
| Colour use | Neutral surface, brand colour on button and links only | Brand palette | Full palette | Text colours only |

The budgets are the PRD's targets [R], set below Gmail's clipping threshold of about
102 KB [V][EM-11] to leave room for link rewriting by the sending platform. Above the
budget `template lint` warns (S-01); above 100 KB it is critical.

One-time codes and reset links appear only in T1 templates, with no other link above
them (PRD SEC-10).

Colour use is enforced by the theme, not by you: a T1 email uses the same classes as
a T3 email, but only the modules its tier permits.

## Permitted modules and their order

The order of content inside the email is the order of `blocks` in the content file.
The table says which modules a tier may contain and where the fixed parts go. It is
derived from the constraints above; where the PRD's table is silent about a module,
the entry is this skill's reading of it [R]. A
module the tier does not permit is not built even if the content file has the block:
report it for `email-strategy-planner` or `email-copywriter` instead.

| Position | Module | Snippet | T1 | T2 | T3 | T4 |
|---|---|---|---|---|---|---|
| Head | Title and preview text | `preview-text.mjml` | yes | yes | yes | yes |
| 1 | Header with logo | `header-logo.mjml` | yes | yes | yes | no |
| 1 | Header with text wordmark (when no hosted logo exists) | `header-wordmark.mjml` | yes | yes | yes | optional |
| 2 | Hero image | `image.mjml` (`hero-img`) | no | optional | yes | no |
| 3 | Heading (one `h1`) | `heading.mjml` | yes | yes | yes | as the opening line, `<h1>` inside a `text` block |
| 4 | Paragraphs, lists | `paragraph.mjml`, `list.mjml` | yes | yes | yes | yes |
| 4 | One-time code | `code.mjml` | yes | no | no | no |
| 4 | Key/value rows | `key-value.mjml` | yes | yes | yes | no |
| 4 | Line items with thumbnails | `line-items.mjml` | yes | yes | yes | no |
| 4 | Product row | `product-row.mjml` | no | two-up only | yes, 2 to 4 across | no |
| 4 | Content image | `image.mjml` (`img`) | no | yes, within the image limit | yes, within the image limit | no |
| 4 | Divider | `divider.mjml` | yes | yes | yes | no |
| 4 | Conditional block | `conditional.mjml` | yes | yes | yes | yes |
| 5 | Primary button | `button.mjml` / `button-vml.mjml` | one | one | one | no |
| 5 | Secondary button | `button.mjml` | no | one | up to three | no |
| 5 | Text link | `text-link.mjml` | yes | yes | yes | one |
| 6 | Signature | `signature.mjml` | optional | optional | optional | yes |
| 7 | Closing spacer | `<mj-spacer mj-class="spacer" />` | yes | yes | yes | yes |
| 8 | Footer, transactional or commercial | `footer-transactional.mjml` / `footer-commercial.mjml` | yes | yes | yes | yes |

Counting images: the logo counts as one; a thumbnail or product image inside a loop
counts once however many items are rendered.

## Removal priority when the size budget is exceeded

This order is the skill's own rule for applying the PRD's budgets [R]. Remove the
first item your email has, rebuild, and check the size again. Never remove the
footer, the primary call to action, the heading, a one-time code, or any text of the
content file: if only those remain and the email is still over budget, record the
finding and report it; the content has to be shortened by `email-copywriter`.

| Order | T1 | T2 | T3 | T4 |
|---|---|---|---|---|
| 1 | Line-item thumbnail cell | Motion (`motion-fade`; GIF → its static image) | Motion (`motion-fade`; GIF → its static image) | Signature image, if any |
| 2 | Line-item quantity note | Secondary button → text link | Secondary buttons → text links, last first | Wordmark header |
| 3 | Divider | Product row button | Product row buttons | — |
| 4 | Logo → text wordmark | Hero image | Content images, last first | — |
| 5 | — | Line-item thumbnail cell | Hero image | — |
| 6 | — | Divider | Divider | — |
| 7 | — | Logo → text wordmark | Logo → text wordmark | — |

Each `mj-section` costs roughly 1.5 KB of compiled HTML and each `mj-text` about
0.5 KB (measured on MJML 5.4.1 with the fixture theme); a block inside a loop counts
once. Fewer sections is the cheapest saving: keep consecutive blocks in one
`mj-section` and one `mj-column` instead of opening a section per block.

## Layout tokens you may read

Only the `layout` group of `design/email.tokens.json` is an authoring input. The theme
already applies `textAlign`, `headerAlign`, `buttonAlign`, `buttonWidth` and
`contentWidth` through the classes; you do not repeat them in the source.

| Token | What it changes for you |
|---|---|
| `layout.heroPattern` | How the brand treats a hero. In every case a hero is built only if the content file has a `hero` block: `none` → an image hero only when the block carries an image; `image` → `hero-img`; `color_band` → the hero block's heading and text in a `section-band` section, no image. With no `hero` block, the value changes nothing. |
| `layout.contentWidth` | The maximum width of any image you give a width to |
| `logo.src` (the one value read outside `layout`) | Empty → use `header-wordmark.mjml` instead of `header-logo.mjml` |

## Theme classes

Sources reference these and write no literal colour, font, font size or line height.
`mj-class` names go on MJML components; `ek-` names go on raw HTML inside `mj-text`,
`mj-table` or `mj-raw`.

| Use | `mj-class` |
|---|---|
| Sections (`mj-section`) | `section`, `section-header`, `section-tight`, `section-band`, `section-cards`, `section-letter`, `section-footer` |
| Columns (`mj-column`) | `card` (a product card inside `section-cards`) |
| Text (`mj-text`) | `h1`, `h2`, `h3`, `text`, `lead`, `small`, `muted`, `label`, `value`, `price`, `code`, `footer-text` |
| Buttons (`mj-button`) | `btn-primary`, `btn-secondary` |
| Images (`mj-image`) | `logo` (carries its own `src`, `alt` and size), `img`, `hero-img`, `card-img`, `thumb` |
| Other | `divider` (`mj-divider`), `spacer` (`mj-spacer`), `motion-fade` (added after an image class; see `motion-policy.md`) |

| Raw HTML class | Where |
|---|---|
| `ek-link` | A link in body text |
| `ek-footer-link` | A link in the footer |
| `ek-wordmark` | The store name used as a text logo |
| `ek-note` | Small muted text inside a block (`<span>`) |
| `ek-cell-label`, `ek-cell-value` | Cells of a key/value row or a price cell, inside `mj-table` |
| `ek-cell-thumb`, `ek-thumb-img` | The thumbnail cell and its `<img>` in a line-item row |
| `ek-vml-btn-cell`, `ek-vml-btn` | The VML-backed button snippet |

`mj-table` is styled by the theme (`ek-table`); give it `role="presentation"` when it
only lays out label and value pairs.

Pairings: `muted`, `small`, `label` and `ek-note` are meant for the content surface
(`section`, `section-tight`, `section-cards`, `section-letter`). On `section-band` and
`section-footer` use `text` or `footer-text`; lint reports a pairing whose contrast is
too low (A-03).

### Theme values for raw VML

VML attributes for Outlook cannot take a class. Inside `mj-raw` only, write
`ek-theme(<key>)` and `template build` replaces it with the theme's value. Keys:
`btn-primary.fill`, `btn-primary.text`, `btn-secondary.fill`, `btn-secondary.text`,
`btn-secondary.border`, `btn.font-family`, `btn.font-size`, `btn.font-weight`,
`btn.height`, `btn.arcsize`. They are used by `assets/snippets/button-vml.mjml`; you
should not need them anywhere else.
