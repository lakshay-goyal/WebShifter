# Agency default theme

[Themes](../Themes%20-%20Library.md)

A product-first storefront baseline: warm neutral surfaces, near-black type, hairline dividers and an evergreen brand action. The product photography carries the colour; green is used for action and focus, not as a decorative wash. The light patch inherits the shared semantic base; the dark patch maps explicit night values.

- System UI stack (Inter first when installed, then the platform UI font). No network font request.
- Warm canvas `#F8F7F3`, white surfaces and a subtle stone tint for product media.
- Evergreen primary action, near-black body copy and neutral secondary buttons.
- Hairline card and divider borders with a stronger control border for inputs, checkboxes and steppers.
- Sale uses a restrained burnt red; rating stars use a dedicated bright gold and a darker gold for text.
- Explicit light and dark mappings; comfortable density by default.

| Role | Light | Notes |
| --- | --- | --- |
| Canvas | `#F8F7F3` | Warm page background |
| Surface | `#FFFFFF` | Cards, headers and inputs |
| Surface subtle | `#F2F0EB` | Product media, quiet panels |
| Text | `#17231D` | Near-black with a green undertone |
| Muted text | `#5E6B63` | Secondary metadata |
| Border | `#E2DFD8` | Hairline dividers and cards |
| Control border | `#8A928C` | Inputs, checks, steppers |
| Action | `#126747` | Primary buttons, links and focus |
| Sale | `#C2410C` | Sale prices and promotional badges |
| Rating star | `#F2B01E` | Filled stars and rating bars |
| Rating text | `#946200` | Rating labels and gold-on-light chip text |

Evidence: [2026 storefront visual direction](../../references/Storefront%20Visual%20Direction%20-%202026.md). Sources: [light patch](agency-default-light.tokens.json), [dark patch](agency-default-dark.tokens.json), [shared semantics](../../tokens/semantic-design.tokens.json). Adjust through [the cookbook](../Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).
