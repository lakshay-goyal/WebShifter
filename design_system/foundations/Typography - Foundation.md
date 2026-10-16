# Typography

[Foundations](Foundations%20-%20Overview.md) · [Customization](../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md)

The baseline uses system fonts so references work offline without licensing or loading dependencies. The editorial example uses Georgia for headings. These demonstrate theme mechanics; approved client fonts should replace the semantic family mapping.

| Decision | Token |
| --- | --- |
| Body and heading family | `--ss-font-body`, `--ss-font-heading` |
| Monospace content | `--ss-font-mono` |
| Scale | `--ss-type-small`, `body`, `lead`, `h3`, `h2`, `h1` |
| Weights | `--ss-weight-normal`, `medium`, `strong`, `bold` |
| Leading | `--ss-leading-body`, `heading`, `control` |
| Tracking | `--ss-tracking-body`, `heading` |

Choose semantic HTML heading levels by document structure, then use classes/tokens for visual size. A large number is not necessarily a heading. The preview wrapper has its own h1; when extracting a page pattern, set the actual page title appropriately.

Use rem values so user settings and text enlargement remain effective. Keep body line height comfortable and prose within the reading width. Avoid all-caps paragraphs and forced line breaks used only to mimic one viewport.

For custom fonts, record family, license, source, supported scripts, available weights, fallback stack and loading strategy. Self-host licensed assets when appropriate; define `@font-face` in the project adapter and set `font-display: swap` after considering layout shift. Do not assume weight 650 exists in a static family: map the strong token to an available weight.

Test product titles, names, prices, accented Latin characters and required scripts such as Devanagari. Allow enough line height for marks and avoid clipping text into a fixed-height label. Narrow layouts should wrap rather than shrink important body text.
