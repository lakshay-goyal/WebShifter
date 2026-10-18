---
id: file-input
title: File input
type: component
status: reference
version: 0.2.0
tags: [design-system, forms]
---
# File input

Let people choose files through the native file picker.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/file-input-reference.html) · [CSS](reference/file-input.css) · [Metadata](file-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Product images, attachments and import files.

**Avoid:** Promising upload completion when a file is merely selected.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| accept | Picker hint; validate actual content server-side. |
| multiple | Optional, set explicit count and size limits. |
| name | Form field key. |

## Variants, states and behavior

Empty, selected, uploading, rejected and complete belong to the application flow. The reference covers native selection only.

Native picker opens on activation. Use multipart submission or a platform uploader; server checks size, type and authorization.

## Accessibility

Use visible label and linked limit text. Any custom drop zone must retain the keyboard file input.

## Responsive and content rules

Filenames can be long. Provide remove/retry actions in a future upload-list pattern rather than squeezing them into the control.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `picker button radius` | `--ss-radius-control` |
| `control border` | `--ss-color-border` |

## Dependencies and adoption

`text-input`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1062)
