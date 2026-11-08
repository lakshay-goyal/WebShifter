# Client delivery runbook

## 1. Intake

Record:

- business model and primary conversion;
- catalogue size, currencies, tax and shipping regions;
- editing team and content model;
- integrations (ERP, CRM, accounting, warehouse, email, analytics);
- consent/privacy regime and data residency;
- traffic/availability expectations;
- whether a native app, headless frontend or AI channel is genuinely required.

Do not select blocks from habit. Select them from requirements.

## 2. Choose the architecture

| Requirement | Default |
| --- | --- |
| Content/marketing site | Block theme + native WordPress |
| Ordinary store | Block theme + native Woo checkout |
| Premium interaction, app-like UX | Block theme first; add `headless` only with a measured reason |
| Native mobile | WordPress/Woo backend + Expo consuming shared packages |
| Merchant AI operations | `ai-abilities` + `mcp`, read-only first |
| ERP/CRM integration | `crm-webhooks` + a client-specific block |
| High-risk/regulated | `security`, `privacy`, `consent`, `diagnostics`, `backups`, `maintenance` |

## 3. Compose the blocks

Create `config/clients/<client>.json`:

```json
{
  "name": "acme",
  "extends": "../../agency.config.json",
  "include": ["woocommerce", "crm-webhooks", "cdn", "privacy", "search"],
  "exclude": ["comments", "maintenance"],
  "presets": { "security": "strict" },
  "settings": {
    "core": { "brand_name": "Acme" },
    "woocommerce": { "currency": "GBP", "country": "GB:ENG" },
    "crm-webhooks": {
      "endpoints": [
        {
          "url": "https://hooks.acme.test/woocommerce",
          "secret": "set-in-env",
          "events": ["order.created", "order.status_changed"]
        }
      ]
    }
  }
}
```

```bash
bun run agency plan --config config/clients/acme.json
bun run agency validate --config config/clients/acme.json
```

Review the plan output with the client. Confirm the plugin and Composer
dependencies it prints.

## 4. Scaffold the client repository

```bash
bun run agency scaffold \
  --config config/clients/acme.json \
  --out ../clients/acme
cd ../clients/acme
git init
bun run agency setup
```

The scaffold contains only the selected blocks. It does not inherit the agency's
example configs or unrelated modules.

## 5. Brand and content

1. Copy `packages/design-tokens/clients/example-brand.json` to the client name.
2. Change colours, type, spacing and radius.
3. Generate and review:

```bash
bun packages/design-tokens/bin/generate.mjs \
  --client packages/design-tokens/clients/acme.json

bun packages/design-tokens/bin/apply-theme.mjs --dry-run
bun packages/design-tokens/bin/apply-theme.mjs
```

4. Replace placeholder pages and navigation with `wp post` commands or the
   editor.
5. Add the logo/icon via the Site Editor.
6. Review every pattern at mobile, tablet and desktop widths.

## 6. Client-specific behaviour

If the requirement is not covered by an existing block:

```bash
bun run agency new-module acme-erp-sync
```

Keep it in the client repository, not the agency baseline, unless it is genuinely
reusable. Publish reusable blocks as versioned packages later.

## 7. Quality gate

- [ ] `bun run blocks:validate` passes.
- [ ] `bun run agency lint --all` passes.
- [ ] `php -l` passes and Plugin Check is clean for distributed plugins.
- [ ] Health endpoint returns 200.
- [ ] Every selected block appears in `wp eval 'var_dump(agency_manifest());'`.
- [ ] Forms submit and email arrives (check Mailpit locally).
- [ ] Redirects and 404s behave.
- [ ] Consent gates analytics before and after acceptance.
- [ ] Mobile menu, focus states and skip link work.
- [ ] Woo: variable product, coupon, shipping, checkout, order, refund.
- [ ] Webhooks deliver with a valid signature and retry on failure.
- [ ] Headless: CORS allowlist, preview and revalidation tested.
- [ ] AI: permitted and forbidden identities tested for every ability.
- [ ] Backup and restore drill completed.
- [ ] Accessibility spot check (keyboard, zoom, reduced motion).

## 8. Handover

Provide:

- the composition file and a short "what is enabled and why" note;
- environment variable names, not values;
- admin roles and capabilities;
- update/maintenance schedule;
- backup/restore procedure;
- integration contacts and payload examples;
- known limitations and deferred work;
- a rollback commit/tag.

## 9. Maintenance

- Upgrade WordPress/WooCommerce in staging first.
- Re-run `bun run blocks:validate` and the E2E critical path before release.
- Never update a block's default in a way that silently changes a live client;
  add a preset or a client override.
- Remove deprecated client-specific blocks after confirming no content depends
  on them.
