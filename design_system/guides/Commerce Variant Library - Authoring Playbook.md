# Commerce variant library - authoring playbook

[Components](../components/Components%20-%20Library.md) · [Contribution template](../governance/Component%20Documentation%20-%20Authoring%20Template.md) · [Universal contract](Universal%20Component%20Contract%20-%20Guide.md)

Read this before adding or changing any component in `components/`. It is the working standard for the 0.5.x commerce variant library: every component is a multi-variant, fully tweakable building block that a codegen agent can select and re-shape for a client storefront.

## 1. Why the variant-first model

One component per concept, many named appearances. An agent building a storefront should never hand-roll a control or default to a single look; it picks `<component> + <variant> + <size>` and then tunes documented CSS variables. This mirrors the developer experience of shadcn/ui (variant keys, `defaultVariants`, sub-components, `cn()`-style extension) expressed in framework-neutral HTML classes and custom properties.

Hard rules:

- Additive only. Never remove or rename an existing class, attribute or data hook; existing references, patterns, layouts and adapter code must keep working. New aliases are allowed.
- E-commerce first. Every variant must answer a real storefront need (browse, compare, decide, buy, track, help). No variant without a documented "use this when".
- Honest data. Sale, stock, countdown and rating variants only present values the platform actually has.

## 2. The variant API contract

| Axis | Attribute | Class equivalent | Meaning |
| --- | --- | --- | --- |
| Appearance/role | `data-variant="<value>"` | `.ss-<component>--<value>` | Pick the visual role. First value in metadata is the default. |
| Size | `data-size="<value>"` | `.ss-<component>--<value>` / `--ss-<component>-size` | Geometry scale: `xs`, `sm`, `md`, `lg`, `xl` where applicable. |
| Shape | `data-shape="<value>"` | `.ss-<component>--<value>` | Corner treatment where it is a real product decision. |
| Semantic color | `data-tone="<value>"` | `.ss-<component>--<value>` | Meaning color independent of shape: `neutral`, `info`, `success`, `warning`, `danger`, `sale`, `rating`. |
| Status | `data-state="<value>"` | `.ss-<component>--<value>` | Documented non-interactive status: `out-of-stock`, `unavailable`, `loading`, `sold-out`, `selected`. |
| Interaction state | native + ARIA | — | `:hover`, `:focus-visible`, `:active`, `:disabled`, `aria-pressed`, `aria-busy`, `aria-invalid`, `aria-current`. |

Aliases: keep earlier names as documented aliases (`small` → `sm`, `default` → `primary`, `destructive` → `danger`). List them in both the contract and metadata.

Every interactive component supports: hover (paint only, never layout shift), focus-visible (shared 3px outline), active, disabled, busy/pending where an adapter submits. Touch targets stay ≥44px on coarse pointers; smaller sizes grow automatically via `@media (pointer: coarse)`.

## 3. The CSS pattern

- Namespaced, one rule per line, Tailwind `@apply` source in `reference/<id>.css`. Never edit generated bundles.
- Root class `.ss-<component>` reads variables with token fallbacks: `var(--ss-<component>-x, var(--ss-color-…))`. Variant/tone/size rules only set variables or a few structural properties. Every `var()` is either defined in the same file, in the token layer, or has a fallback — the validator rejects undefined references.
- Colors come from semantic tokens (`--ss-color-*`) or `color-mix()` derived from them. New reusable meanings get a semantic token (`sale`, `rating` exist for this reason); do not hardcode hex values in component CSS.
- Variant hooks are public API: document every `--ss-<component>-*` variable in the contract table and in `customization` metadata with its default and effect.
- Structure via logical properties (`inline-size`, `padding-inline`, `inset-inline-start`). Progressive enhancement: native elements first (`<dialog>`, `<details>`, `<select>`, radios), JS only as an enhancement declared in metadata.
- Reduced motion is handled by the foundation; never ship an animation that is the only cue.

## 4. Reference pages

Each `reference/<id>-reference.html` is a standalone gallery used by the catalog and the Figma capture:

1. Header block (`ss-demo` + header) with purpose and links (keep existing link paths).
2. One `ss-demo-stage` per axis: appearances, sizes/shapes/states, tones/status, commerce compositions.
3. One stage titled "Tweak every value" once the component has more than ~4 variables: show inline `style="--ss-<component>-…: …"` overrides.
4. A final `<section class="ss-demo-stage" data-reference>` with the canonical composition (the Figma/exporter capture). Exactly one per page.
5. Sample content only, clearly illustrative; no emojis, no fake claims, no copyrighted assets. Every interactive demo control is real HTML with correct labels; demos stay local (no network).

## 5. Contract and metadata

Contract (`<Name> - Component.md`): frontmatter (`id`, `title`, `type: component`, `status`, `version`), purpose line, links, "Choose this component" with a variant table (need → variant → typical copy), anatomy table, variants/states/behavior, accessibility, responsive/content rules, customize table listing variable → default → effect, dependencies/adoption.

Metadata (`<id>.component.json`): extend `props` (name, type, default, `values`, aliases, `attribute`, `classPattern`), `states`, `slots`, `customization`, `commerceUse`. Keep `order`, `aliases`, `figma`, `tokenRoles`, `styleFormat`, `summary`. Version stays until the release bump.

## 6. Target variant matrix (authoritative for 0.5.0)

Actions:

- `button`: primary(default), secondary, soft, outline, ghost, link, express, sale, danger; xs–xl; shapes pill/square; icon-only; spinner. Done.
- `icon-button`: solid(default), soft, outline, quiet, contrast, floating, danger; sizes xs–lg; shapes square/circle; badge slot; pressed state.
- `link`: inline(default), navigation, subtle, cta, muted; aria-current; icon-end.

Commerce:

- `product-card`: marketplace(default), deal, compact, horizontal, editorial, overlay, mini; states out-of-stock/low-stock/saved/loading; price/delivery/cta/quick-view subslots.
- `price`: standard(default), compact, hero, deal, inline; sale, range, unit-price, unavailable, free.
- `rating`: stars(default), compact, chip, panel, input; sizes xs–lg; tone gold/green chip.
- `badge`: soft(default), solid, outline, count; tones neutral/info/success/warning/danger/sale/rating; sizes sm/md; shapes pill/square/circle.
- `cart-item`: row(default), compact, panel, mini; updating/failed/unavailable states; quantity, price, delivery, save-for-later slots.
- `quantity-selector`: outline(default), soft, separated, inline, pill, select; sizes sm–lg; min/max/step/invalid/busy.
- `variant-picker`: chips(default), swatches, image-swatches, tiles, dropdown; selected/sold-out/low-stock; size axis.
- `delivery-promise`: panel(default), soft, inline, compact, pincode; known/unknown/made-to-order/unavailable/free.

Content: `accordion` divided|boxed|soft|plain; `avatar` circle|square|group + xs–xl; `badge` above; `card` bordered|soft|raised|plain + interactive + padding axis; `divider` solid|dashed|dotted + spacing; `icon` xs–xl + tones; `image` product|square|portrait|wide|video + zoom; `list` divided|striped|compact|inline|specs|check; `stat` standard|soft|inline|compact; `table` standard|striped|minimal|cards + sticky.

Feedback: `alert` soft|outline|rail|banner + tones incl. sale; `empty-state` plain|panel|inline|search; `progress` standard|slim|strong + tones; `skeleton` text|product|row|detail|media; `toast` surface|success|outline|cart|promo.

Forms: `field` stacked|horizontal|inset|inline; `text-input` outline|filled|underline + affix/group; `textarea` outline|filled|underline + counter; `select` outline|filled|underline; `checkbox` plain|soft|tile; `radio` plain|soft|tile (+price, sold-out); `switch` plain|row|tile; `range` standard|panel|minimal|dual + value output; `date-input` outline|filled|underline; `file-input` outline|panel|minimal + upload list; `search-input` bar|pill|minimal + suggestion panel.

Navigation: `header` marketplace|boutique|minimal|promo + sticky + cart count; `breadcrumbs` plain|soft|bordered + separator axis; `disclosure-nav` bordered|soft|rail|columns; `pagination` boxed|pill|minimal + summary/sizes; `stepper` line|cards|vertical|progress; `tabs` underline|segmented|pills|chips + scroll.

Overlays: `dialog` standard|compact|wide|media|confirm; `drawer` end|start|bottom|filter|cart|full; `tooltip` surface|contrast|compact.

## 7. Quality gate

For every component change:

1. `python3 tools/build.py` compiles; fix any `@apply`/token error it reports.
2. `python3 tools/validate.py` — ignore only the expected `Figma source snapshot stale` lines until the release recapture; everything else must pass.
3. Render the reference at 1280px and 320px in light and dark for both brands (catalog preview or direct page). No overflow, no clipped labels, images illustrative.
4. Keyboard: reachable controls, visible focus, correct roles/labels; interactive demos work without network.
5. Contrast: new color pairs meet 4.5:1 (text) / 3:1 (UI); check solid tone badges and sale text both modes.
6. Update contract + metadata + `[data-reference]` capture together; bump the version only during a release.

[Changelog](../governance/Design%20System%20-%20Changelog.md) · [Release rules](../governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md)
