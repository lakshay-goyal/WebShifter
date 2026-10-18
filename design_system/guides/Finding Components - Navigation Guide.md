# Route by the user task

[Guides](Agent%20Workflows%20-%20Overview.md) · [Compact index](../agent-index.json)

| Need | Component or pattern |
| --- | --- |
| Trigger / navigate | [Button](../components/actions/button/Button%20-%20Component.md) / [link](../components/actions/link/Link%20-%20Component.md) |
| Collect data | [Forms category](../components/forms/Forms%20-%20Component%20Library.md) and [validation pattern](../patterns/forms/form-validation/Form%20Validation%20-%20Pattern.md) |
| Choose one or many | [Radio](../components/forms/radio/Radio%20Group%20-%20Component.md), [select](../components/forms/select/Select%20-%20Component.md), [checkbox](../components/forms/checkbox/Checkbox%20-%20Component.md) |
| Show optional content | [Accordion](../components/content/accordion/Accordion%20-%20Component.md) or [tabs](../components/navigation/tabs/Tabs%20-%20Component.md) |
| Interrupt for a bounded task | [Dialog](../components/overlays/dialog/Modal%20Dialog%20-%20Component.md) or [drawer](../components/overlays/drawer/Drawer%20-%20Component.md) |
| Explain / confirm | [Alert](../components/feedback/alert/Alert%20-%20Component.md), [toast](../components/feedback/toast/Toast%20-%20Component.md), [empty state](../components/feedback/empty-state/Empty%20State%20-%20Component.md) |
| Show records | [Table](../components/content/table/Data%20Table%20-%20Component.md), [list](../components/content/list/Structured%20List%20-%20Component.md), [metric](../components/content/stat/Metric%20Card%20-%20Component.md) |
| Sell a product | [Commerce components](../components/commerce/Commerce%20-%20Component%20Library.md) and [commerce patterns](../patterns/commerce/Commerce%20-%20Pattern%20Library.md) |
| Build a public page | [Marketing patterns](../patterns/marketing/Marketing%20-%20Pattern%20Library.md) and [templates](../templates/Page%20Recipes%20-%20Library.md) |
| Arrange content | [Layouts](../layouts/Layouts%20-%20Library.md) |

## When there is no match

Do not imitate a complex widget by adding ARIA to a visually similar component. Autocomplete/combobox, command menus, date-range calendars, tree views, rich text, drag-and-drop, interactive charts and virtualized data grids are explicit gaps in 0.1.0. Prefer an existing accessible platform control or a maintained specialist library, then write an adapter contract. See [roadmap](../governance/Design%20System%20Status%20and%20Roadmap.md).

Use `python3 tools/find.py QUERY` for exact IDs, titles and aliases before broader matches. Use [the staged loader](Agent%20Context%20Loading%20-%20Workflow.md) for the chosen ID. Each result points to a focused contract. Load only its dependency closure; visual similarity alone does not establish reusability.

Each contract opens with a **variant-selection table** (choose the appearance by role), then anatomy,
states and a customization table of `--ss-<component>-*` variables. Pick a variant with the
`data-variant` / `data-size` / `data-tone` attributes or the equivalent `ss-<component>--<value>`
class, and tune values through the documented hooks instead of editing component CSS.
