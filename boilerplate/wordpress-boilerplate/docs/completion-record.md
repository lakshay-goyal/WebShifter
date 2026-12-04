# Completion record

Fill this in for each client release. Do not record a feature as working without
the evidence listed. The rows below describe the boilerplate itself; a client copy
replaces "Result in this repository" with what that client actually has.

The `ecom-release` skill writes this record at handover. Services that need the
client's own accounts, licences or hosting are listed in [activation.md](activation.md).

| Area | Result in this repository | Evidence | Remaining work |
|---|---|---|---|
| Workspace / Git / CI | Bun workspace, `.github/workflows/validate.yml` (composition, PHP, browser gates, manual storefront gates) | `bun run check`, `bun run harness:check`, `bun run harness:test` | Run CI on the client repository |
| WordPress core | Bedrock layout, `roots/wordpress` 7.1, PHP 8.3+ | `composer validate --strict` and `composer install` in `wordpress/site` | Client host, PHP version and memory checked against [activation.md](activation.md#hosting-limits) |
| Service modules | Modules in `modules/<id>/`, composed by `bin/agency.mjs` | `bun run agency lint --all`, `bun run blocks:plan`, `php -l` on every module file | Only the modules the client selected, each with a reason in `CLIENT.md` |
| Module regression tests | Standalone PHP tests in `modules/*/tests/*-tests.php` | `bun run test:modules` (CI: PHP job) | Run the isolated-site tests by hand on a disposable site when the module ships |
| Block theme | `agency-block-theme` with the client's signature layer | `bun run check:design-system`, `bun run components:smoke` | Client design approved; Site Editor edits checked by the client |
| Components | PHP/CSS/Gutenberg component library | `bun run components:smoke`, `bun run components:variants` | Client-specific variants reviewed in the browser |
| WooCommerce | WooCommerce 11.2 with HPOS-aware modules | `bun run test:storefront`, `bun run test:commerce` | Real catalog, tax, shipping zones and live gateway (see activation) |
| Agency Agents | Email, WhatsApp and Pinterest agents as mu-plugin modules or the `agency-agents` plugin zip | `bun run test:modules`, `bun run agents:package` | Client completes **Agency Agents → Setup**; real sends, messages and pins checked |
| AI abilities / MCP | `ai-abilities` (Abilities API + guarded REST mirror), `mcp` guard for the MCP Adapter | `php tests/php/headless-permissions.php` | Capability, role allowlist and rate limits set per client; adapter version checked |
| Headless | `headless` module (CORS, previews, signed revalidation) | `php tests/php/headless-permissions.php` | Front-end origin, preview secret and revalidation URL per client |
| Agent harness | `.agents/` skills and gates, `context/` per client | `python3 .agents/harness/validate_pack.py`, `python3 .agents/harness/inventory.py --check` | Client `context/` filled from intake; evidence kept per release |
| Mobile | Responsive web only; no native app in the baseline | Responsive screenshots from the browser gates | A native app is a separate, scoped deliverable |
| Client services | Checklist in [activation.md](activation.md) | — | Client-specific licences, accounts and approvals |

## Commands used

```bash
bun install --frozen-lockfile
bun run check
bun run harness:check
bun run harness:test
bun run test:modules
bun run agency lint --all
(cd wordpress/site && composer validate --strict && composer install)
# With the local stack running (bun run dev):
bun run test:storefront
bun run test:commerce
bun run components:smoke
```

## Not executed in the boilerplate

Live payment gateway onboarding, real email/WhatsApp/Pinterest provider accounts,
extension licence activation, production hosting, DNS, TLS, backups on the
client's host and a native app build. These need the client's own accounts and
must be completed and recorded per client.
