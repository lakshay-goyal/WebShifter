# 0001: Portable core with native adapters

Date: 2026-10-16 · Status: adopted for the initial vault · [Governance](../Design%20System%20Maintenance%20-%20Overview.md)

## Context

The supplied conversation asks for one agency design authority, readable in Obsidian, reusable across Shopify, WordPress, Odoo and other applications. Agents should build reusable project components before assembling pages and should change brand values without rewriting every component.

## Decision

Keep human-readable Markdown contracts, DTCG-style token JSON, vanilla HTML/CSS/JS references, a machine catalog and platform adaptation guides in the same directory. Use semantic tokens and independent brand/mode/density axes. Compose layouts into components, patterns and page recipes. Distribute selected source with an explicit version and dependency closure.

## Consequences

The design decisions and behavior contracts travel across frameworks. Platform-native implementation still requires work and acceptance. Client-owned source can be customized, but central fixes require explicit adoption. Generated CSS and mappings reduce duplicated values, while a documented token subset avoids implying full standards-tool compatibility.

A single Web Component package is not the default: platform editors, rendering, form behavior and encapsulation need case-by-case evaluation. The local source registry is intentionally simple and is not a published shadcn registry. A future distribution format should follow demonstrated project needs.

## Conversation analysis

**Accepted requirements:** central Obsidian authority; vanilla references; reusable/customizable components; nested navigation; component-first builds; paired platform and design vaults; traceable maintenance.

**Corrections carried forward:** HTML alone cannot specify interactive behavior; fonts and values need authoritative sources; theme changes differ from composition changes; copied components do not update automatically; restricted surfaces cannot accept arbitrary agency CSS.

**Assumptions:** proposed visual defaults are demonstrations until selected for a project. No client names or real data are supplied. “Kumas” is not identifiable from the source. Initial adapters are guides rather than tested installations.

[External research](../../references/Design%20System%20Research%20-%20Official%20Sources.md) supports format and platform choices; the agency’s directory structure and authoring workflow are local design decisions.
