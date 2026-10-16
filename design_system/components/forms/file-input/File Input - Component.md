---
id: file-input
title: File input
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# File input

Let people choose files through the native file picker.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/file-input-reference.html) · [CSS](reference/file-input.css) · [Metadata](file-input.component.json)

## Choose this component

**Use:** Product images, attachments and import files.

**Avoid:** Promising upload completion when a file is merely selected.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`text-input`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
