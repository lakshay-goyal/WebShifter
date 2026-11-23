# Commerce design-system audit closure — 2026-11-11

All actionable component and workflow findings from this audit are resolved in
both boilerplates. Platform-native APIs remain intentionally adapted; the shared
intent contract now documents and tests those mappings instead of implying that
React props and Gutenberg attributes must be identical.

| Original finding | Resolution |
| --- | --- |
| Hero layout/tone differences | Both adapters support split, centered, overlay, minimal, compact and transparent, surface, muted, brand. WordPress retains soft/contrast aliases and saved explicit alignment. Shared `contracts/commerce-ui.json` documents slots, headings, media positions, defaults and native-only composition differences. Checks compare actual React exported types and WordPress manifests to the contract. |
| Fixed Hero and React Button styling | New scoped hooks control heading size/font/weight/leading/tracking/width, description, section spacing, media geometry/radius, overlay and control padding/size/type. CSS fallbacks preserve meaningful defaults while allowing client overrides. Browser checks confirm computed values change. |
| Sixteen WordPress families lacked hook documentation | All 16 now have consumed, documented customization hooks. Every one of the 77 families has hook documentation. Strict checks reject empty customization and hooks with no CSS consumer. The formerly unused product-detail thumbnail-size hook now controls thumbnail max width. |
| Async section states and interaction proof | Both ProductGrid adapters support explicit loading/error/empty/ready compositions with bounded 1–12 skeletons and caller-owned request/retry behavior. Error takes precedence over empty, loading over error. Browser/PHP tests exercise these states plus stock/disabled feedback, keyboard focus and reduced motion. |
| Client-specific design accountability | The shared client-bound design contract and named design/verification evidence gates remain active. Audience and gender relevance require documented input/research; product genre is separate. Designs require at least two non-color decisions, real component parameters, responsive/state plans, and requested Figma delivery. |

## Component sources and contracts

React source lives in `packages/components/src`; WordPress source lives in
`modules/components/components`. Each package's `contracts/commerce-ui.json` is
identical and records the shared intent and native mappings. Existing heading
and layout defaults are documented rather than silently unified: WordPress
preserves h2/minimal, React h1/split. Use explicit heading/variant choices in page
compositions. ReactNode slots map to validated WordPress text/URL slots or native
blocks. Shared architecture does not require every platform to run React.

WordPress now has 77 component families, 501 props, 529 content slots and 856
documented CSS hooks. All families expose multiple appearance/layout options.
The six layout primitives and 21 storefront section counterparts remain intact.

The visual review also identified and fixed two React Hero rendering defects:
font-size class merging removed title line-height, and free-ratio images did not
fill reserved media geometry. Browser regressions now assert leading and image
coverage as well as viewport geometry. WordPress grid layout now starts with one
column at narrow widths and applies the selected columns at the wider breakpoint.

## Verification performed

- Both harness suites: 80 tests discovered; Shopify passes 80, WordPress passes
  78 with two Shopify-only scaffold/export tests skipped.
- Full Shopify workspace typecheck and storefront production build pass.
- React component typecheck, 71-family SSR rendering, actual exported Hero type
  contract checks and ProductGrid precedence/count tests pass.
- WordPress strict component checks, canonical Hero/slot contracts, all module
  lint, composition validation and 20 CLI/scaffold/guard regressions pass.
- Real WordPress PHP/Gutenberg rendering: all 77 families, combined gallery,
  1,472 parameter/example cases and invalid enum normalization pass. PHP lint
  covers the changed renderers and the new development fixture.
- Development-only Gutenberg write/read/update/render/delete fixture verifies
  saved client tokens and title levels survive persistence and reach output.
- Browser suites pass 50 React and 61 WordPress checks at 320/768/1440 widths, all five Hero layouts, two contrasting
  client theme scopes, computed typography/spacing, relevant UI states, keyboard
  interactions and reduced motion. WordPress also checks a live CSS override in
  every formerly undocumented family. JSON results and screenshots are captured
  in the workspace `design-verification-artifacts/` directory.
- WordPress local commerce integration passes nonce/auth denial, catalog, cart
  add/update/remove, stock limits, variant selection, coupon/shipping, native
  checkout, persisted test order, confirmation authorization and emptied cart;
  its fixture performs cleanup. Shopify's ten client-readiness checks and two
  admin-database regressions pass, including request-bound cart/session behavior.
- Token/section parity, shared harness runtime parity, fresh source inventories,
  strict vault lint and reviewed repository baselines are checked before handoff.

## Using and maintaining the fixes

Run `bun run check:design-system` in either repository and the component checks
listed in the package README. See `.agents/harness/DESIGN.md` for design gates.
The React package includes an isolated Vite preview (`bun run preview`) that
requires no store credentials. WordPress's `tests/design-preview.php` runs only
on a development site, validates a temporary Gutenberg draft, deletes it, and
exports production-rendered fixture HTML for browser testing.

The existing per-client release gates remain necessary: actual client design
approval, requested Figma deliverables, actual store configuration and payment or
native-device acceptance belong to that client's isolated project. These are
future project inputs, not unresolved boilerplate defects. This audit does not
claim to certify an unspecified client's brand fit or a live payment provider.
