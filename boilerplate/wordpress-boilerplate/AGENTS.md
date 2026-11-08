# AGENTS.md

Operating instructions for AI agents and new engineers in this repository.

## The model

- A **block** is a directory under `modules/<id>/` with `module.json`, a PHP
  entry file and a `README.md`. Blocks are selected per client.
- `agency.config.json` is the current composition. `config/clients/*.json` are
  examples that extend it.
- `bun run agency sync` regenerates `wordpress/site/web/app/mu-plugins/agency/`
  and `agency-loader.php`. Those files are generated. Never hand-edit them.
- Business behaviour belongs in a block, not the theme.
- The theme owns presentation: `theme.json`, templates, parts, patterns, CSS.

## Commands

```bash
bun run blocks:list                  # catalogue + enabled state
bun run agency show <id>             # settings and presets
bun run blocks:plan                  # resolved composition, settings, deps
bun run blocks:validate              # registry + composition validation
bun run agency lint <id> [...]       # one or more blocks
bun run blocks:sync                  # write generated loader/config
bun run agency setup                 # full Docker + WP-CLI bootstrap
bun run agency wp <args>             # WP-CLI passthrough
bun test tests/cli                   # composition CLI tests
```

PHP lint:

```bash
docker run --rm -v "$PWD":/app -w /app php:8.3-cli sh -c \
  'find modules -name "*.php" -print0 | xargs -0 -n1 php -l'
```

## Before changing a block

1. Read `docs/architecture/module-contract.md`.
2. Read the block's `module.json` and README.
3. Check whether the setting belongs in this block or another block.
4. Add a typed setting rather than hard-coding a client value.
5. Update the README settings table.
6. Run `bun run agency lint <id>` and `php -l`.

## Adding a block

```bash
bun run agency new-module my-service
# edit modules/my-service/module.json and modules/my-service/my-service.php
bun run agency lint my-service
bun run agency enable my-service --config config/clients/example-marketing.json
bun run blocks:plan --config config/clients/example-marketing.json
```

Then include it in the baseline or a client config only when it is generally
useful. The catalogue is allowed to be larger than any one client.

## Hard rules

- Do not put durable business logic in the theme.
- Do not edit `wordpress/site/web/wp/` or `vendor/`; they are Composer output.
- Do not commit `wordpress/site/.env`, generated secrets or database dumps.
- Do not call `error_log()` directly in a block; use `agency_log()`.
- Do not expose WooCommerce `/wc/v3` credentials to a browser or mobile app.
- Do not write orders with raw `wp_posts`/`postmeta`; use Woo CRUD/HPOS.
- Do not add a setting that the code never reads.
- Do not make `permission_callback => '__return_true'` for mutating routes.
- Do not assume a block is activated normally; blocks load through the loader,
  so activation hooks do not fire.
- Do not let one client's code become a dependency of every other client.

## Verification is evidence

"Done" means:

- `bun run blocks:validate` passes.
- `bun run agency lint --all` passes.
- `php -l` passes for every touched PHP file.
- The generated loader boots (`bun run agency sync` + curl health).
- Any REST route has a positive and negative permission test.
- Any UI change has a screenshot or browser check.
- Any commerce change is tested through cart/checkout, not only unit tests.

## Working in parallel

- Stay inside your assigned `modules/<id>/` directory.
- Do not edit shared files (`bin/agency.mjs`, `agency.config.json`, theme,
  infrastructure) unless the task explicitly owns them.
- If you need a shared change, report it instead of racing another workstream.
- Run `git status` before and after to spot unexpected changes.

## Client delivery

Use `docs/runbooks/client-delivery.md`. The short version:

```bash
bun run agency plan --config config/clients/<client>.json
bun run agency scaffold --config config/clients/<client>.json --out ../clients/<client>
cd ../clients/<client>
bun run agency setup
```

Never reuse one WordPress database, secret set or user table for unrelated
clients. Use separate repositories and deployments; reserve Multisite for a
genuine organisational network.
