# Module contract

> **Terminology.** A **service module** is a directory under `modules/<id>/` (`module.json`, a PHP entry file and a `README.md`) that is selected per client. Older docs and the `blocks:*` CLI scripts (`bun run blocks:list`, `blocks:plan`, `blocks:validate`, `blocks:sync`) call it a "block"; those command names are unchanged. A **Gutenberg block** is a WordPress editor block, such as `agency-ui/*`, `agency-storefront/*` or a core/WooCommerce block, registered by the theme or the components module. Design and theme work always means Gutenberg blocks.

Every service in this boilerplate is a **service module** (called a **block** in
older docs and in the `blocks:*` CLI scripts): a self-contained directory under
`modules/<id>/` with a `module.json` manifest, a PHP entry file, and a README.
The CLI reads the manifest to build a client-specific WordPress loader. Nothing
in a block may assume another block is present except the ones it declares in
`requires`.

## Directory shape

```text
modules/<id>/
├── module.json      # required manifest
├── <id>.php         # required entry for mu-plugin/plugin blocks
├── README.md        # required operator documentation
├── assets/          # optional CSS/JS shipped with the block
└── views/           # optional PHP templates
```

Config-only blocks may set `"type": "config"` and `"entry": ""`. Theme blocks are
reserved for the theme package and are not loaded by the PHP loader.

## Manifest

```json
{
  "$schema": "../../config/schema/module.schema.json",
  "id": "security",
  "name": "Security Hardening",
  "version": "1.0.0",
  "description": "One or two sentences. This is shown in the CLI and admin screen.",
  "category": "security",
  "type": "mu-plugin",
  "entry": "security.php",
  "requires": ["core"],
  "recommends": [],
  "conflicts": [],
  "requiresPlugins": [],
  "composer": [],
  "tags": ["headers", "login"],
  "docs": "README.md",
  "settings": {},
  "presets": {}
}
```

Rules:

- `id` must match the directory name and be kebab-case.
- `requires` should include `"core"` for any block that calls `agency_config()`.
- Use `requiresPlugins` for WordPress.org slugs such as `woocommerce`; the setup
  script installs and activates them.
- Use `composer` for Composer constraints such as
  `"wpackagist-plugin/woocommerce:^11.2"`.
- `conflicts` is for blocks that cannot coexist (for example two analytics
  injectors). Name the reason in the README.
- `always` is reserved for `core`.

## Settings

Settings are the contract between the agency and the client. Every setting is
tunable per client with no code change.

```json
"settings": {
  "enable_headers": {
    "type": "boolean",
    "default": true,
    "label": "Security headers",
    "description": "Send X-Content-Type-Options, Referrer-Policy and related headers.",
    "env": "AGENCY_SECURITY_ENABLE_HEADERS"
  },
  "hsts_max_age": {
    "type": "integer",
    "default": 31536000,
    "minimum": 0,
    "label": "HSTS max-age",
    "description": "Seconds browsers should remember HTTPS. Set 0 to disable."
  },
  "provider": {
    "type": "string",
    "default": "none",
    "enum": ["none", "ga4", "plausible"],
    "label": "Analytics provider",
    "description": "Provider to inject. Use none when another plugin owns analytics."
  }
}
```

Guidelines:

- Use `snake_case` keys. They map to `agency_config('<id>', '<key>')`.
- Every setting needs `type`, `default`, `label` and `description`.
- Add `minimum`/`maximum` for numbers, `enum` for closed string sets.
- Mark tokens, passwords and webhook secrets `"sensitive": true`. The CLI masks
  them in `plan` output.
- Store credentials in environment variables where possible and declare `env`.
  Generated code never writes secrets to the manifest; `.env.agency.example`
  documents the variable names.
- Presets are named bundles of overrides:

```json
"presets": {
  "balanced": { "label": "Balanced", "settings": {} },
  "strict": {
    "label": "Strict",
    "settings": { "enable_headers": true, "hsts_max_age": 63072000 }
  }
}
```

## PHP runtime API

The generated loader defines these global helpers before any block loads. Always
guard optional WordPress functions.

```php
agency_config(string $module, ?string $key = null, mixed $default = null): mixed
agency_setting(string $module, string $key, mixed $default = null): mixed // env override
agency_module_enabled(string $module): bool
agency_module(string $module): ?array
agency_manifest(): array
agency_log(string $channel, string $message, array $context = []): void
agency_json(array $payload, int $status = 200): WP_REST_Response
agency_client_ip(): string
agency_rate_limit(string $bucket, int $limit, int $windowSeconds): bool
agency_normalize_slug(string $value): string
```

Entry file pattern:

```php
<?php
declare(strict_types=1);

namespace Agency\Modules\Security;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public function boot(): void
    {
        if (!(bool) agency_config('security', 'enabled', true)) {
            return;
        }
        add_action('init', [$this, 'init']);
    }

    public function init(): void
    {
        // ...
    }
}

(new Plugin())->boot();
```

Do not assume the block is loaded through normal plugin activation: it is a
must-use block required by `agency-loader.php`. `register_activation_hook()` will
not fire. Create options lazily, and use `init` or later for anything that needs
WordPress registries.

## Safety rules

- Escape all output (`esc_html`, `esc_attr`, `esc_url`, `wp_kses_post`).
- Sanitise all input (`sanitize_text_field`, `absint`, `rest_sanitize_boolean`,
  schema validation).
- Every REST route needs a real `permission_callback`; `__return_true` is only
  acceptable for public, non-mutating data.
- Nonces protect CSRF, not authorisation. Check capabilities as well.
- Never expose WooCommerce `/wc/v3` consumer secrets to a browser or app.
- Use WooCommerce CRUD/HPOS APIs, never direct `wp_posts` writes for orders.
- Use `wp_schedule_single_event` / Action Scheduler for slow work; never block a
  front-end request with a remote call that can fail slowly.
- Do not call `error_log()` directly; use `agency_log()`.
- Do not create database tables when an option, CPT or metadata will do.
- Prefix everything: options `agency_<block>_*`, post types `agency_*`,
  capabilities `manage_agency_*`, hooks `agency_<block>_*`.

## Client config

```json
{
  "name": "acme",
  "extends": "../../agency.config.json",
  "include": ["woocommerce", "forms"],
  "exclude": ["comments"],
  "presets": { "security": "strict" },
  "settings": {
    "forms": { "recipients": ["hello@acme.test"] }
  }
}
```

Resolution order for each setting:

1. manifest default
2. selected preset
3. parent config `settings`
4. client config `settings`
5. environment variable when read through `agency_setting()` / `agency_env()`

## Local checks

```bash
bun run agency lint <id>
bun run agency show <id>
bun run agency validate --config config/clients/example-store.json
bun run agency plan --config config/clients/example-store.json
php -l modules/<id>/<id>.php   # when PHP is available
```
