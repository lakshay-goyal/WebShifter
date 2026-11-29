"""Where the page plan's new copy goes on a CMS-backed product / collection page (spec C6).

On Shopify and WordPress the title, meta description and product description of a product or collection are admin
data, shared by one route template, so writing them into the template would put one product's copy on every product.
admin_content_changes(ctx, changes) therefore rewrites the page plan's changes for such a page:

    head.title / head.description   -> admin_migration
                                       Shopify: admin{platform 'shopify', resource product | collection, handle,
                                       field 'seo.title' | 'seo.description', value, command productUpdate / collectionUpdate}
                                       WordPress: the description becomes the post excerpt (product: `wp post update
                                       --post_excerpt`, also the Woo short description; collection: the term description)
    content.direct_answer, new content.section[n], content.faq (Shopify)
                                    -> one admin_migration change of `descriptionHtml` (the summary first, then the
                                       sections and FAQ, merged into the existing description by the owner)
    on Hydrogen the head is first bound to the admin `seo` fields: hydrogen_head.head_binding_changes() code changes,
    and every admin change depends on the `binding.head.meta` change.

Every other page, and code-owned literal copy on a non-CMS stack, keeps its `code` change unchanged. The agent never
writes to the admin: the migration file is for the owner.
"""

from __future__ import annotations

import json
import re
import shlex

from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals.change_record_v2 import client_platform
from seo_agents.seo_optimization.change_proposals.platform_bindings.hydrogen_head import head_binding_changes, meta_binding_id

ADMIN_RESOURCES = ('product', 'collection')
SHOPIFY_SEO_FIELDS = {'head.title': 'seo.title', 'head.description': 'seo.description'}
DESCRIPTION_FIELDS = ('content.direct_answer', 'content.section', 'content.faq')
SHOPIFY_MUTATION = {'product': 'productUpdate(product: {{id: "<product id of {handle}>", seo: {{{key}: {value}}}}})',
                    'collection': 'collectionUpdate(input: {{id: "<collection id of {handle}>", seo: {{{key}: {value}}}}})'}
SHOPIFY_DESCRIPTION_MUTATION = {
    'product': 'productUpdate(product: {{id: "<product id of {handle}>", descriptionHtml: {value}}})',
    'collection': 'collectionUpdate(input: {{id: "<collection id of {handle}>", descriptionHtml: {value}}})'}
WP_TAXONOMY = 'product_cat'


def handle_of(url):
    """The resource handle: the last path segment of the URL ('/products/teak-bowl' -> 'teak-bowl')."""
    parts = [p for p in re.split(r'[/?#]', (url or '').split('?')[0]) if p]
    return parts[-1] if parts else ''


def hydrogen_route_file(ctx):
    """The route module that renders this page's head (the title field's edit file, else the template), or None."""
    edit = (ctx.head_field('title') or {}).get('edit') or {}
    for candidate in (edit.get('file'), ctx.get('template')):
        if isinstance(candidate, str) and re.search(r'/routes/[^/]+\.(?:tsx|jsx)$', candidate):
            return candidate
    return None


def admin_target(platform, resource, handle, field):
    return {'kind': 'cms', 'scope': 'data', 'verified': True, 'file': None,
            'key': f'admin:{platform}:{resource}:{handle}:{field}', 'where': f'{platform} admin: {resource} {handle}'}


def admin_change(ctx, change, field, admin, *, depends_on=(), html=None):
    """A copy of the page plan change, applied by the owner in the admin (no code snippet)."""
    made = change_operations.make_change(
        ctx, 'page_plan', change['field'], change.get('current'), admin['value'], op='set_text',
        target=admin_target(admin['platform'], admin['resource'], admin['handle'], field),
        rationale=change.get('rationale') or 'Admin-owned content', html=html or change.get('html'),
        confidence=change.get('confidence') or 0.8, depends_on=depends_on, requirement='content',
        applier='admin_migration', admin=admin, extra={'v2_op': 'admin_value'})
    made.pop('code', None)
    return made


def shopify_admin(resource, handle, field, value):
    if field == 'descriptionHtml':
        command = SHOPIFY_DESCRIPTION_MUTATION[resource].format(handle=handle, value=json.dumps(value))
    else:
        command = SHOPIFY_MUTATION[resource].format(handle=handle, key=field.split('.')[1], value=json.dumps(value))
    return {'platform': 'shopify', 'resource': resource, 'handle': handle, 'field': field, 'value': value,
            'type': 'merge_into_description' if field == 'descriptionHtml' else 'replace', 'command': command,
            'where_in_admin': f'{resource.title()}s > {handle} > ' + (
                'Description (keep the existing text; add the summary first, the new sections below)'
                if field == 'descriptionHtml' else 'Search engine listing')}


def wordpress_admin(resource, handle, value):
    if resource == 'product':
        command = (f'wp post update "$(wp post list --post_type=product --name={shlex.quote(handle)} --field=ID)" '
                   f'--post_excerpt={shlex.quote(value)}')
        return {'platform': 'wordpress', 'resource': 'product', 'handle': handle, 'field': 'post_excerpt', 'value': value,
                'command': command, 'where_in_admin': f'Products > {handle} > Product short description'}
    command = (f'wp term update {WP_TAXONOMY} "$(wp term get {WP_TAXONOMY} {shlex.quote(handle)} --by=slug --field=term_id)" '
               f'--description={shlex.quote(value)}')
    return {'platform': 'wordpress', 'resource': 'collection', 'handle': handle, 'field': 'term_description',
            'value': value, 'command': command, 'where_in_admin': f'Products > Categories > {handle} > Description'}


def is_description_change(change):
    field = change.get('field') or ''
    if not field.startswith(DESCRIPTION_FIELDS):
        return False
    return not (field.startswith('content.section') and change.get('op') != 'insert_node')


def shopify_changes(ctx, resource, handle, changes):
    route = hydrogen_route_file(ctx)
    bindings = head_binding_changes(route, resource, repo_root=ctx.get('repo_root'), ctx=ctx) if route else []
    meta_id = meta_binding_id(bindings)
    depends = [meta_id] if meta_id else []
    out, description = list(bindings), []
    for change in changes:
        field = change.get('field')
        if field in SHOPIFY_SEO_FIELDS:
            admin = shopify_admin(resource, handle, SHOPIFY_SEO_FIELDS[field], change['value'])
            out.append(admin_change(ctx, change, admin['field'], admin, depends_on=depends))
        elif is_description_change(change) and change.get('html'):
            description.append(change)
        else:
            out.append(change)
    if description:
        html = '\n'.join(c['html'] for c in description)
        admin = shopify_admin(resource, handle, 'descriptionHtml', html)
        first = {**description[0], 'field': 'content.description_html', 'current': None,
                 'rationale': 'Answer-first summary, sections and FAQ for the admin description (not the shared template)'}
        out.append(admin_change(ctx, first, 'descriptionHtml', admin, html=html))
    return out


def wordpress_changes(ctx, resource, handle, changes):
    out = []
    for change in changes:
        if change.get('field') == 'head.description':
            admin = wordpress_admin(resource, handle, change['value'])
            out.append(admin_change(ctx, change, admin['field'], admin))
        else:
            out.append(change)
    return out


def admin_content_changes(ctx, changes):
    """The page plan's changes with admin-owned copy moved to admin_migration (see the module docstring)."""
    resource = ctx.page_type()
    platform = client_platform(ctx)
    if resource not in ADMIN_RESOURCES or platform not in ('shopify', 'wordpress'):
        return changes
    handle = handle_of(ctx['url'])
    if not handle:
        return changes
    if platform == 'shopify':
        return shopify_changes(ctx, resource, handle, changes)
    return wordpress_changes(ctx, resource, handle, changes)
