---
id: file-input
title: File input
type: component
status: reference
version: 0.4.0
tags: [design-system, forms]
---
# File input

Let people choose files through the native file picker.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/file-input-reference.html) · [CSS](reference/file-input.css) · [Metadata](file-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product artwork, return evidence, seller imports and other single or bounded file choices.

**Avoid:** claiming a file is uploaded when it is only selected; avoid an unlabelled drop zone or a custom picker that hides the native input. Never promise a format or size the server does not enforce.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Compact, native picker in a normal form | `outline` (default) | Product photos |
| Large upload target for artwork or photos | `panel` (dropzone) | Upload your design |
| Light secondary question ("add a return photo") | `minimal` | Return photo |
| Several files with a stated limit | any variant + `multiple` | Up to 6 files, 5 MB each |
| Selected files with preview, name, size and remove | `.ss-file-input-list` | tote-design-front.png · 1.4 MB |
| Dragging a file over the panel | `data-dragover` | Drop to upload |
| Unavailable upload | `disabled` + explanation | — |
| Rejected file | `aria-invalid="true"` + danger message / row `data-state="rejected"` | under 10 MB |
| Result being transferred | row `data-state="uploading"` / `aria-busy` | Uploading… 60% |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `class` | `ss-input ss-file` for the native picker; the panel variant uses a `.ss-file-panel` wrapper with a `.ss-file-drop` label. |
| `data-variant` | `outline` (default), `panel` (structural, via `.ss-file-panel`), `minimal` (`.ss-file--minimal`). |
| `accept` | Picker hint only — validate the real content on the server. |
| `multiple` | Explicitly bound the count and the size in help text; the platform enforces them. |
| label | A visible `<label>` is required. In the panel variant the drop zone *is* the label; the input sits inside it and stays focusable. |
| hint slot | `.ss-file-drop-title` and `.ss-file-drop-hint` inside the panel. |
| list slot | `.ss-file-input-list` with `.ss-file-input-item` rows: `.ss-file-input-preview`, `.ss-file-input-name`, `.ss-file-input-size`, `.ss-file-input-remove` and an optional `.ss-file-input-progress` bar. |
| help slot | `.ss-file-help` (also carries `.ss-field-help`) under the control; `.ss-input-error` for a rejected file. |

## Variants, states and behavior

`outline` styles the native picker button through `::file-selector-button`. `panel` replaces the small
control with a dashed label that opens the same native picker — the input is visually hidden with
`.ss-sr-only` but remains focusable, so `Tab` reaches it and `:focus-within` draws the shared 3px focus
ring around the whole panel. `minimal` removes the input chrome and styles the picker button as an
action-coloured link.

States shown in the reference: hover (panel fill and border), focus-within ring, disabled (muted,
leaves the tab order), a bounded `multiple` picker, a rejected file with a danger message and row, an
uploading row with the progress bar, and the filled list. **Drag over is not a CSS pseudo-class** —
there is no native `:drag-over` — so the adapter adds `data-dragover` on `dragenter` and removes it on
`dragleave`, `drop` or `dragend`; the component only paints the `[data-dragover]` state.

The panel is a drop-zone *appearance*: real drag-and-drop, previews, progress, retry and removal belong
to the application adapter. Selecting a file is not uploading it — say so in the surrounding copy.
Rejections and limits are adapter decisions; the row and message repeat the limit and the fix, and the
server validates MIME type, size and count again. Progress is announced through a status or live
region, never colour alone.

## Accessibility

The label must name the file purpose, not the control ("Upload your design", not "Choose file"). Link
help text with `aria-describedby`, including accepted formats and size limits. Keep the native input: a
`<div>` drop zone alone cannot be operated by keyboard or assistive technology. Hover must never be the
only way to discover the control. Each list row keeps a 44px remove button with a name that includes
the file ("Remove tote-design-front.png"); an uploading row keeps its cancel control operable.

## Responsive and content rules

The panel fills its container and wraps its hint text, so it holds at 320px. Long filenames belong in
the upload list, not inside the control — list names wrap with `overflow-wrap:anywhere`. State the
count, formats and size limits in words; keep the hint to one line where possible and let the help text
carry the detail. On coarse pointers the native file field is at least 48px tall (`3rem`); the label
and help text stay at 16px so mobile browsers do not zoom.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-file-gap` | `--ss-space-3` | Space between label, control, panel and help text. |
| `--ss-file-radius` | `--ss-radius-control` | Panel, drop zone and list row corner radius. |
| `--ss-file-background` | `--ss-color-surface-subtle` | Panel fill (drop zone uses the same hook). |
| `--ss-file-border-color` | `--ss-color-border` | Panel dashed border. |
| `--ss-file-input-progress` | `40%` | Fill width of the uploading progress bar. |

The native picker keeps the shared `text-input` box styling (`--ss-input-radius`,
`--ss-input-background`, `--ss-input-border-color`). The panel's icon, title and hint use semantic
text tokens; the rejected border, row and message use the danger token.

## Dependencies and adoption

`text-input` (native control and shared states). No JavaScript. The platform adapter owns file
selection, drag-and-drop and its `data-dragover` toggle, upload progress, MIME and size validation on
the server, virus scanning, storage authorization and the upload list with remove/retry actions —
including keeping the file list in sync with the stored files, not only with the picker.
`.ss-sr-only` comes from the foundation; `.ss-field-help` comes from the field conventions and is
applied alongside `.ss-file-help` so the exported fragment stays styled on its own.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1062)
