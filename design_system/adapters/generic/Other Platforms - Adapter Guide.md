# Other platforms and restricted surfaces

[Adapters](../Platform%20Adapters%20-%20Overview.md)

The conversation mentions “Kumas” without an unambiguous product, version or documentation URL. This vault does not guess its identity or claim support. Use this checklist once the actual platform is identified.

## Capability assessment

1. Identify product, version, rendering surface and editor. Can you control semantic HTML, CSS assets, JavaScript lifecycle and server actions?
2. Find the native reusable unit: template, block, widget, component or module. Inspect existing implementations before replacing them.
3. Determine theme/token settings, supported custom properties, sanitization rules, iframe/Shadow DOM boundaries, CSP and asset hosting requirements.
4. Map component slots, variants, labels, keyboard behavior and state ownership. Mark each as equivalent, adapted or unsupported.
5. Verify real business data and actions through supported APIs. A visually similar preview does not establish compatibility.
6. Record version-specific evidence and tested limitations before promoting the adapter.

## Restricted environments

Use the platform’s supported native components and branding properties. Semantic roles such as primary action or warning can still guide choices when arbitrary CSS is unavailable. Document visual differences instead of claiming identical output.

Email clients, PDF renderers and native mobile apps need separate reference implementations. This HTML library cannot be assumed to transfer their layout, interaction or accessibility behavior unchanged.

## New adapter contract

Create `adapters/<surface>/<Platform and Surface> - Adapter.md` with status, supported version, mapping table, asset integration, editor controls, lifecycle, data/escaping rules, limitations and acceptance evidence. Add source examples only after checking the current official documentation and target runtime. Link that platform’s separate knowledge vault for detailed API information.
