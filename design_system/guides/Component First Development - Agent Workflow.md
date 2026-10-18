# Build components before pages

[Guides](Agent%20Workflows%20-%20Overview.md) · [Project template](../projects/_template/Project%20Manifest%20-%20Template%20Guide.md)

A project should create its own reusable implementation layer from the central contracts, then compose pages from it. The central HTML remains the translation reference; it is not a reason to paste the same markup separately into every page.

## 1. Establish the project contract

Record the brief, audience, critical tasks, content model, locale, brand assets, platform/version/surface, design-system version and platform-vault location. Choose a theme and density based on actual content. Do not assume a storefront and an inventory dashboard need identical composition or spacing.

## 2. Inventory before implementation

Create a table with screen, required ID, decision, variant and integration need. For a product page this could be `breadcrumbs`, `media-gallery`, `price`, `variant-picker`, `quantity-selector`, `purchase-panel`, `accordion`. Read the pattern first, then its dependencies. A dependency can define behavior that is not evident from a screenshot.

Decisions are **reuse**, **project variant**, **adapter required**, or **missing**. A new color is a theme decision, not a new button. A new interaction such as asynchronous autocomplete is a new contract, not a select with styling.

Every contract records its design variants, sizes, tone attributes, states and customization variables (0.3.0+). Record the chosen variant per screen in the inventory — for example button `primary` for the main purchase action, `outline` to compare, `ghost` for quiet product tools. Prefer a documented variant or hook over restyling: change an attribute or class, or override a `--ss-<component>-*` variable in the project theme; do not fork the component CSS.

## 3. Implement in isolation

Create platform-native reusable units: Liquid snippets/sections, WordPress block styles/patterns, QWeb/Owl components, or framework components. Keep one implementation of each selected component within the project. Bind tokens once and avoid multiple resets competing with the host theme.

Render default, focus, unavailable, loading and error states that apply. Test long copy, missing imagery and translations. Real IDs must be unique per instance. Initialize/dispose behavior according to the runtime; the standalone scripts demonstrate logic rather than a universal mounting lifecycle.

## 4. Assemble and integrate

Build patterns from those project components, then pages from the patterns. The adapter owns money formatting, record identifiers, routing, validation, availability and persistence. Do not replace platform truth with preview data. Keep business state out of decorative CSS classes.

## 5. Verify and record

Verify complete tasks: selection → request → authoritative response → displayed result → recovery. Check keyboard operation and mobile behavior in the actual platform editor as well as the published view. Record exceptions, version and hashes in the project manifest. Share a central improvement only when it is useful beyond the current client.

## Useful handoff prompt

> Read this project’s brief and manifest. Use this vault’s Design System - Home.md and AGENTS.md plus the referenced platform-vault notes. Inventory required components and patterns, resolve dependencies, establish the client theme, then implement reusable platform components before pages. Preserve the contracts, document gaps and verify actual user flows. Treat reference examples as sample UI; connect real platform data and behavior explicitly.

Use [staged context](Agent%20Context%20Loading%20-%20Workflow.md): discover IDs, read planning contracts, then load implementation sources for the selected manifest. Reuse file hashes only within a context that actually retains the earlier reads.
