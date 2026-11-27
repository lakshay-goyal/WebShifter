# Client editability across Shopify surfaces

The requirement is no hard-coded **client-controlled** content, media, branding, layout choices or business rules. Protocol strings, stable schema identifiers, algorithm constants, generic safe defaults, tests and fixtures may remain in code when classified and justified. Do not turn every numeric literal into an admin setting; do not hide merchant configuration in environment variables.

Shopify products, variants, collections, pages, navigation, files and other native records own suitable content. Additional structured content may use merchant-editable metafields/metaobjects or an authenticated embedded-admin editor with persistent storage. Confirm current definition/access capabilities in the exact Shopify API version. [Shopify metaobjects documentation](https://shopify.dev/docs/apps/build/metaobjects) describes structured fields and ownership/access; it does not automatically wire a Hydrogen page to those records.

## Binding record

Use `context/design/editability.json` with a top-level `fields` array. Keep runtime-required properties and extend with task-specific metadata:

```json
{
  "schema_version": 1,
  "fields": [
    {
      "id": "home.hero.heading",
      "requirement_id": "REQ-001",
      "kind": "content",
      "source_of_truth": "Shopify merchant-owned homepage metaobject heading field",
      "admin_surface": "Shopify Admin > Content > Metaobjects > Homepage",
      "read_paths": ["apps/storefront/app/routes/home.tsx"],
      "verification": {
        "admin_roundtrip": "context/evidence/run-001/hero-admin-roundtrip.json",
        "visual_regression": "context/evidence/run-001/hero-responsive.json"
      }
    }
  ],
  "agency_owned": [
    {
      "id": "signature.wave-divider",
      "owner": "agency",
      "category": "shape-language",
      "paths": ["apps/storefront/app/signature/dividers"],
      "rationale": "Organic divider and motif set designed for this client's signature system",
      "merchant_field_ids": ["home.hero.heading"]
    }
  ]
}
```

These paths are examples; do not copy evidence references before the files exist. Add field type, permitted values, validation, editor role, writer, fallback, cache policy, publication state, locale and selected consumers. The runtime manifest checker is only one gate; it cannot prove external dashboards work.

## Agency-owned art direction

Not every client-specific visual value is merchant content. Fonts, SVG motifs and illustrations, shape language, signature sections, decorative layers and signature motion are agency-owned: list them under `agency_owned` with `owner: "agency"`, a `category` (typography, motif, shape-language, signature-section, decorative-layer, illustration, motion), exact `paths` inside the signature layer (`apps/storefront/app/signature/`, `apps/storefront/public/signature/`), a `rationale` and the `merchant_field_ids` a signature section renders. They need no admin editor, persistence, read path or admin/propagation evidence. `audit-editability` still checks that the paths exist inside the layer, that the files carry no content claims (reviews, ratings, prices, offers, stock/urgency, countdowns, signup success) and no presentation copy or declared client-owned literals. Do not use the class to hide merchant copy, media or products.

## Implementation details

- Persist media as platform references/IDs, not source-file URLs. Deliver alt text, crop/focal point and gallery ordering controls where scoped.
- Provide validated semantic token fields for the merchant palette, spacing/density and component variants where scoped; display typography and motifs are agency-owned. Convert stored settings into runtime CSS variables; native apps read a safe public projection. Arbitrary executable CSS or scripts are not required for editability.
- Page composition stores allowed section IDs, order, visibility, data source and validated props. Components remain source code; clients edit supported properties through controls.
- Server readers must honor locale, access/publication rules and sensible missing-value behavior. Missing required client data must be visible to admins instead of silently showing demo branding.
- Preserve Shopify price/inventory/discount/shipping authorities. Any custom rule gets a dashboard field, validated persistence and a proven consumer, including Function configuration when selected.
- Implement cache invalidation, refresh/revalidation and rollback. A saved admin value that remains stale in the storefront fails acceptance. Avoid exposing private records in public configuration payloads.

## Three independent verification layers

1. **Static source and binding audit:** review changed code plus generated findings for client strings, asset paths, thresholds, colors and labels. Every client-controlled field needs a real binding, owning requirement, reader and editor. Record narrow exclusions with reason. Scanner silence is not a universal proof.
2. **Integration contract tests:** change persisted data through the real service boundary in a test environment, read/render the consumer, assert the new value and permissions/validation, then restore. Cover cache invalidation and all selected web/native consumers. Mocks supplement but do not replace this boundary.
3. **Dashboard round trip:** an authorized merchant edits and publishes representative/all required binding families through actual dashboards; verify storefront and selected devices visually, refresh/restart as applicable, confirm no source diff/build/deployment was needed, and revert test edits. Capture before/after screenshots and sanitized record IDs. Missing provider access is blocked evidence.

Client handoff includes editing instructions for each binding family, supported limits, roles, draft/publish behavior and recovery. An application with only local JSON or a token file is not dashboard editable.
