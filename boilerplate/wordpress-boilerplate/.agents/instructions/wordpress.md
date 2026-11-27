# Agent instructions — WordPress

- Service modules load as must-use plugins through `agency-loader.php`.
  `register_activation_hook()` does not fire; create options lazily.
- Register post types, taxonomies, Gutenberg blocks, REST routes and shortcodes on `init`
  (or `rest_api_init` for routes).
- Use `agency_config()` for behaviour on the current request and
  `agency_setting()` when an environment override is required.
- Guard optional plugins with `class_exists()` / `function_exists()`.
- Use `wp_schedule_single_event()` or Action Scheduler for remote/slow work.
- Escape output and sanitise input at the boundary.
- Use WooCommerce CRUD APIs, never raw order post/meta writes.
- Do not modify WordPress core, `vendor/`, or the generated loader.
- Verify with WP-CLI:

```bash
./infrastructure/scripts/wp eval 'var_dump(agency_module_enabled("security"));'
./infrastructure/scripts/wp eval 'var_dump(agency_config("security"));'
./infrastructure/scripts/wp eval 'var_dump(rest_get_server()->get_routes());'
```
