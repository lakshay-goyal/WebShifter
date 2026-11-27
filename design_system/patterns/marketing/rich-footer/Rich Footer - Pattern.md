---
id: rich-footer
type: pattern
status: reference
version: 0.5.0
---
# Rich footer

Expressive inverse footer with an oversized wordmark, newsletter slot, labelled link columns, social links and a legal row.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/rich-footer-reference.html) · [Composition CSS](reference/rich-footer.css)

Expressiveness: **expressive** · Industries: all · Mood: bold, playful, warm · Variants: `wave-top`

## Content and anatomy

`footer` on the `inverse` / `on-inverse` pair with: an optional top wave edge (`data-variant="wave-top"`; omit the SVG and use `data-variant="flat"` for a straight edge), a newsletter section (heading, promise, labelled email input with hint, submit button), link columns as `nav` landmarks labelled by their headings, a social list with visually hidden service names, an oversized display wordmark (`aria-hidden`, scales with the footer width) and a legal row with policy links and cookie preferences.

## Flow and state ownership

The form is a placeholder: the real newsletter form belongs to the provider (Klaviyo, Mailchimp, the platform customer API) and must keep a visible label, error messaging and consent wording. Links point to real routes.

## Failure and edge cases

No newsletter: drop the section, keep the columns. Many columns: they wrap on narrow screens. Long brand names: the wordmark clips instead of overflowing; shorten or use the logo. Do not put the only copy of legal information in the wordmark.

## Accessibility and motion

Use one site footer (`contentinfo`) per page. Column navigations have unique labels. Social links have accessible names. Focus rings switch to the on-inverse colour so they stay visible on the dark field. All text uses the contrast-checked inverse pair.

## Kit counterparts

SH: `site-footer.tsx`; WP: the block theme footer template part and `site-footer` pattern. This reference is the expressive art-directed variant; the kits do not ship the wordmark or wave edge yet.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [button](../../../components/actions/button/Button%20-%20Component.md)
- [text-input](../../../components/forms/text-input/Text%20Input%20-%20Component.md)
- [link](../../../components/actions/link/Link%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
