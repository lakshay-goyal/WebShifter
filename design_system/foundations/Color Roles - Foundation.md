# Color roles

[Foundations](Foundations%20-%20Overview.md) · [Token files](../tokens/Design%20Tokens%20-%20Guide.md) · [Theme cookbook](../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md)

Components consume semantic roles rather than palette names. `--ss-color-action` means the main action; it can be green for one brand and plum for another. `--ss-palette-green` is a primitive, normally used only by theme authors.

| Role | Purpose | Pairing |
| --- | --- | --- |
| canvas / surface / surface-subtle | Page, card and quiet grouping | text / text-muted |
| action / action-hover | Main interactive fill | on-action |
| border | Visible control and region boundaries | Adjacent surface |
| focus | Keyboard location | Adjacent surfaces |
| success / warning / danger / info | Meaningful status text or border | Matching `*-subtle` fill |
| accent-subtle | Quiet selected context | text |

Always change a fill and its foreground together. Verify the default, hover, disabled, selected and dark-mode treatments; a brand’s logo color is not automatically suitable for small text or a control border. Color never supplies the only meaning: include labels, icons with explanation, or visible status wording.

The default themes are deliberately restrained. Dark mode has its own surface and status mappings rather than an inverted light palette. The editorial theme changes heading typography and shape as well as color.

[The accessibility guide](Accessibility%20-%20Foundation.md) specifies the agency’s contrast targets. Automated contrast checks cover selected token pairs, not text over photography, every composited surface or every project override. Check the rendered interface after changing tokens.

Do not add random hexadecimal values inside component files. Add a reusable semantic role only when it has a clear purpose; use a project-local variable for a genuinely isolated visual exception.
