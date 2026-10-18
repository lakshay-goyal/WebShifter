# Add or improve a reusable unit

[Governance](Design%20System%20Maintenance%20-%20Overview.md) · [Template](Component%20Documentation%20-%20Authoring%20Template.md)

## Decide the scope

Describe the repeated user need and inspect existing components. A new color belongs to a theme; a size may be a variant; a multi-component task belongs to patterns. Add a new component when anatomy or behavior differs meaningfully. Keep one-off client choices in the project until reuse is justified.

## Author a complete contribution

1. Choose a stable ID, category and status. Create its own folder and `reference/` subfolder using the existing convention.
2. Write purpose, when to use/avoid, anatomy/inputs, supported variants/states, interaction, accessibility, responsive/content rules, customization hooks, dependencies and limitations.
3. Add semantic HTML, namespaced CSS using shared tokens and JavaScript only for required behavior. Include default and relevant edge states; clearly distinguish implemented examples from application responsibilities.
4. Add per-reference metadata (`schemaVersion: 1`, stable ID, unique numeric `order`, aliases, summary and the existing path/status/dependency fields) and category/router links. Build generates `design-system.catalog.json`; do not add its entry manually. Dependencies are IDs, not repeated copies of source. Update page/pattern dependencies when composition changes.
5. Build and validate. Run targeted browser/interaction checks and broader checks when shared foundations change. Keep manual or runtime work marked pending.
6. Update changelog and migration notes if needed, then release. The owner/reviewer role can be assigned to the agency maintainer; do not invent named staff.

## Review questions

Does this solve a real repeatable task? Can existing tokens and components express it? Is state owned clearly? Does it remain useful with long content, keyboard interaction and narrow screens? Are examples honest about data and platform support? Does customization preserve semantics and focus? Can an agent find the contract from the parent router?

Before copying a third-party pattern or asset, check its license and record attribution. External examples are research references, not automatic permission to redistribute their source.

After releases, review real adoption feedback. Keep status, known limitations, source-check dates and migration notes current when touching an affected area. There is no automated background maintenance service in this vault.
