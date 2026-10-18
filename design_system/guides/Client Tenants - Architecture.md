# Independent client tenants

[Home](../Design%20System%20-%20Home.md) · [Project manifest](../projects/_template/client-project.manifest.json)

Share versioned contracts and components; isolate each client's configuration, business data and deployment. This repository supplies presentation architecture and a theme exporter, not a production tenant service.

## Boundary

Resolve the tenant from a verified host/store installation on the server. Never accept a query parameter or local-storage value as authorization. Store tenant ID, brand, locale, currency, capabilities, theme version and design-system version in the client configuration. Include tenant ID in database queries, cache keys, cart/session namespaces, storage paths and background jobs. Authorize every operation against that boundary; host branding alone is not isolation.

Prefer independent client deployments/store accounts by default. If a product shares a backend, its platform adapter must implement tenant authorization, per-tenant secrets and limits, audit events and data isolation tests. Explicitly test cross-tenant object access, jobs, caches and export links before release. No tenant backend is shipped here.

## Token cascade

Primitive → semantic → component role → tenant override. Override JSON values, not shared component code. Mode and density are independent choices. Layout structure, state machines and safety constraints are named variants, not arbitrary theme settings. A local property may customize geometry; preserve visible focus, readable contrast, targets and information order.

```sh
python3 tools/tenant_theme.py --config projects/examples/cedar-tenant.json --out /tmp/cedar-theme.css
```

Load the generated stylesheet after system CSS. Put `data-ss-tenant="cedar"`, `data-brand="agency-default"`, `data-mode="light"` and `data-density="comfortable"` on the document root. Tenant CSS matches only that root and the selected mode/density. For embedded multiple brands use separate iframe/document roots; nested theme wrappers are not supported by the root-scoped token build. There is no production tenant switcher.

The exporter validates IDs, token names/types, value ranges and theme choices. It rejects focus/target reductions and checks standard color contrast pairs for every brand/mode combination with overrides. Project testing must still cover component-specific color combinations, forced colors and full content. Never load arbitrary client CSS supplied by an untrusted shopper.

Pin version and source hashes in every client manifest. Upgrade through three-way review; preserve local customizations. Preview controls are temporary experiments, not persisted tenant configuration.
