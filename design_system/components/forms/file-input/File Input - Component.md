---
id: file-input
title: File input
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# File input

Let people choose files through the native file picker.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/file-input-reference.html) · [CSS](reference/file-input.css) · [Metadata](file-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product artwork, return evidence, seller imports and other single or bounded file choices.

**Avoid:** claiming a file is uploaded when it is only selected; avoid an unlabelled drop zone or a custom picker that hides the native input. Never promise a format or size the server does not enforce.

| Need | Variant |
| --- | --- |
| Compact, native picker in a normal form | `outline` |
| Large upload target for artwork or photos | `panel` |
| Light secondary question ("add a return photo") | `minimal` |
| Several files with a stated limit | `outline` or `panel` + `multiple` |
| Unavailable upload | `disabled` + explanation |
| Rejected file | `aria-invalid="true"` + danger message |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `class` | `ss-input ss-file` for the native picker; the panel variant uses a `.ss-file-panel` wrapper with a `.ss-file-drop` label. |
| `data-variant="minimal"` / `ss-file--minimal` | Bare, link-like picker; the panel variant is structural and selected by its wrapper. |
| `accept` | Picker hint only — validate the real content on the server. |
| `multiple` | Explicitly bound the count and the size in help text. |
| label | A visible `<label>` is required. In the panel variant the drop zone *is* the label; the input sits inside it and stays focusable. |
| hint slot | `.ss-file-drop-title` and `.ss-file-drop-hint` inside the panel. |
| help slot | `.ss-file-help` (also carries `.ss-field-help`) under the control; `.ss-input-error` for a rejected file. |

## Variants, states and behavior

`outline` styles the native picker button through `::file-selector-button`. `panel` replaces the small
control with a dashed label that opens the same native picker — the input is visually hidden with
`.ss-sr-only` but remains focusable, so `Tab` reaches it and `:focus-within` draws the shared 3px focus
ring around the whole panel. `minimal` removes the input chrome and styles the picker button as an
action-coloured link.

States shown in the reference: hover (panel fill and border), focus-within ring, disabled (muted, leaves
the tab order), a bounded `multiple` picker, and a rejected file with a danger message and border. The
panel is a drop-zone *appearance*: real drag-and-drop, previews, progress, retry and removal belong to
the application adapter. Selecting a file is not uploading it — say so in the surrounding copy.

## Accessibility

The label must name the file purpose, not the control ("Upload artwork", not "Choose file"). Link help
text with `aria-describedby`, including accepted formats and size limits. Keep the native input: a
`<div>` drop zone alone cannot be operated by keyboard or assistive technology. Hover must never be the
only way to discover the control. Announce upload results through a status region, not through colour.

## Responsive and content rules

The panel fills its container and wraps its hint text, so it holds at 320px. Long filenames belong in
an upload list after selection, not inside the control. State the count, formats and size limits in
words; keep the hint to one line where possible and let the help text carry the detail.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-file-gap` | `--ss-space-3` | Space between label, control, panel and help text. |
| `--ss-file-radius` | `--ss-radius-control` | Panel corner radius. |
| `--ss-file-background` | `--ss-color-surface-subtle` | Panel fill. |
| `--ss-file-border-color` | `--ss-color-border` | Panel dashed border. |

The native picker keeps the shared `text-input` box styling (`--ss-input-radius`,
`--ss-input-background`, `--ss-input-border-color`). The panel's icon, title and hint use semantic
text tokens; the rejected border and message use the danger token.

## Dependencies and adoption

`text-input` (native control and shared states). No JavaScript. The platform adapter owns file
selection, drag-and-drop, upload progress, MIME and size validation on the server, virus scanning,
storage authorization and the upload list with remove/retry actions. `.ss-sr-only` comes from the
foundation; `.ss-field-help` comes from the field conventions and is applied alongside `.ss-file-help`
so the exported fragment stays styled on its own.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1062)
