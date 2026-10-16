# Brand, mode and density

[Home](../Design%20System%20-%20Home.md) · [Customization cookbook](Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) · [New brand checklist](Creating%20a%20Brand%20Theme%20-%20Guide.md)

| Dimension | Included choices | Meaning |
| --- | --- | --- |
| Brand | [Agency default](agency-default/Agency%20Default%20-%20Theme.md), [Editorial](editorial/Editorial%20-%20Theme.md) | Identity and aesthetic decisions |
| Color mode | light, dark | Surface and foreground mapping |
| Density | comfortable, compact | Control/card rhythm |

Set `data-brand`, `data-mode` and `data-density` on the document’s `<html>` element. Defaults are explicit in the references; the library does not persist or infer user preferences. A production theme preference feature should respect user settings and avoid a flash of the wrong mode.

The builder emits base tokens, brand light patches, brand dark patches merged over the default dark palette, then density overrides. These are the vault’s local merge rules. Keep themes on the document root; nested independently themed regions need a separately scoped token strategy and verification.

Themes change values. Patterns change composition. Platform adapters change implementation. Keep those decisions separate so one reusable component contract can serve multiple client identities.
