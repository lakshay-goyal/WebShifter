"""Platform bindings: code changes that bind a CMS-backed client's templates to its loader / admin data instead of
writing literal values (Shopify Hydrogen routes and components, WordPress module settings).

Files:
    client_stack.py            client_stack(ctx): 'shopify-hydrogen' | 'shopify' | 'wordpress' | 'cms' | None (static)
    source_edits.py            create_file / insert_snippet / replace `code{}` blocks cut from the client checkout
    hydrogen_site_routes.py    dynamic /sitemap.xml and /robots.txt routes on the Storefront API `sitemap` field
    wordpress_seo_settings.py  WordPress relies on core + modules/seo; only a disabled sitemap setting is changed
    hydrogen_head.py           head_binding_changes(): product / collection / home meta() bound to the admin `seo`
                               fields through a local app/lib/seo.ts (Hydrogen 2026.10.2 has no getSeoMeta)
"""
