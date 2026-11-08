# Plugin and service stack

The boilerplate installs WordPress.org plugins only when a selected block
declares them. This keeps each client's install to the services it actually
needs.

## Declared by blocks

| Plugin | Declared by | Why |
| --- | --- | --- |
| `woocommerce` | `woocommerce` | Products, cart, checkout, orders, Store API |
| `mcp-adapter` | `mcp` | Projects WordPress/Woo abilities over MCP |

The setup pipeline installs and activates these automatically:

```bash
./infrastructure/scripts/install-plugins.sh
```

Composer dependencies are equally explicit:

```bash
./infrastructure/scripts/apply-composer.sh
# add wpackagist-plugin/woocommerce:^11.2 etc. to wordpress/site/composer.json
```

## Recommended development-only plugins

Not installed by default. Set `INSTALL_DEV_PLUGINS=1` during setup:

```bash
INSTALL_DEV_PLUGINS=1 ./infrastructure/scripts/setup-wordpress.sh
```

| Plugin | Use | Never in production |
| --- | --- | --- |
| Query Monitor | Queries, hooks, HTTP, cron diagnostics | Yes |
| WP Crontrol | Inspect and run scheduled events | Usually |

## Optional capability plugins

Choose only when the client requirement justifies the extra surface.

| Need | Option | Guidance |
| --- | --- | --- |
| GraphQL content API | WPGraphQL | Add only for a GraphQL client; not a Core API |
| Complex SEO workflow | Yoast / Rank Math / SEOPress | `seo` block defers automatically |
| Advanced redirects | Redirection | Prefer `redirects` block unless rules are complex |
| Full-page cache | Host or cache plugin | `performance` is not a page cache |
| Two-factor auth | A reviewed 2FA plugin | Add for privileged admin users |
| Subscriptions/memberships | Proven Woo extension | Prefer proven extension over custom billing |
| Multilingual content | Polylang / WPML | `multilingual` block is hreflang/routing only |
| Search at scale | External search service | Use a client-specific integration block |
| Forms beyond basics | Gravity Forms / Fluent Forms | Then disable the `forms` block |

## Plugins to avoid by default

- Page builders that duplicate the block editor and lock content structure.
- "All-in-one" security/performance suites that overlap several blocks and make
  behaviour hard to reason about.
- Abandoned plugins with no recent compatibility release.
- Plugins that require `wp_posts` order writes or break HPOS.
- Anything that stores secrets in the database in plain text without a clear
  threat model.

## Composer repositories

`wordpress/site/composer.json` uses:

- `https://repo.wp-packages.org` for Roots/WordPress packages;
- `https://wpackagist.org` for WordPress.org plugins/themes.

WordPress core is installed into `web/wp/` and is never committed. Commit
`composer.lock` for reproducible installs.
