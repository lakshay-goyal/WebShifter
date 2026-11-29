"""Check (deterministic, spec C2): every image a page uses is WebP or AVIF, judged by the bytes served, not the name.

The flow, per page:
    page_image_refs(ctx)     every image source: crawler `image_refs` (img currentSrc, srcset candidates, <picture>
                             sources, CSS backgrounds) when present, plus `images`, og:image / twitter:image and icons
    ref_format(ref)          served format (`served_format`, `served_type`, `image_responses`) first, then an explicit
                             `format=` URL parameter, then the file name; SVG counts as modern
    image_strategy(...)      repo_asset | shopify_cdn | wp_uploads | third_party for each non-modern ref
    fix changes              repo_asset: `convert_asset` + one `replace_snippet` per `grep -rn <basename>` hit;
                             shopify_cdn: one site-scoped edit of `shopifyImageUrl()` (explicit format=webp);
                             wp_uploads: `media.convert_webp: true` in agency.config.json, a WebP-preferring
                             `wp_get_attachment_image_src` filter in modules/media/media.php, and the admin-migration
                             `wp media regenerate --yes`; third_party: advice only
    data                     per-page share of modern formats (all refs and first-party only) and every ref's verdict

MediaTechnicalCheck keeps dimensions, lazy loading and weight; it no longer reports format, so no image is reported
for format twice. Converting the files is done by seo-fix with scripts/convert_images.mjs.
"""

from __future__ import annotations

from functools import lru_cache
import os
from pathlib import Path
import re
from urllib.parse import parse_qs, unquote, urlsplit

from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals.change_record_v2 import stable_change_id
from seo_agents.seo_optimization.seo_check_framework.base_seo_check import BaseSeoCheck, check_result
from seo_agents.seo_optimization.seo_check_framework.page_context import PageContext
from seo_agents.seo_optimization.technical_seo_checks import client_code_edits as edits
from seo_agents.seo_optimization.technical_seo_checks.media_technical_check import source_path

CHECK = 'image_format'
MODERN = frozenset({'webp', 'avif', 'svg'})
RASTER = frozenset({'jpg', 'jpeg', 'png', 'gif', 'bmp', 'tif', 'tiff'})
FORMAT_BY_MIME = {'image/webp': 'webp', 'image/avif': 'avif', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
                  'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp', 'image/tiff': 'tiff',
                  'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico'}
OG_IMAGE_PROPERTIES = ('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src')
SHOPIFY_CDN_HOSTS = ('cdn.shopify.com', 'mock.shop')
WP_UPLOAD_PATHS = ('/app/uploads/', '/wp-content/uploads/')
ASSET_ROOT_PATTERNS = (re.compile(r'^(?:public|app|src)/'), re.compile(r'^apps/[^/]+/(?:public|app|src)/'),
                       re.compile(r'^packages/[^/]+/src/'), re.compile(r'^wordpress/site/web/app/themes/'),
                       re.compile(r'^wordpress/themes/[^/]+/assets/'), re.compile(r'^modules/'))
SHOPIFY_HELPER = 'packages/components/src/lib/responsive-image.ts'
SHOPIFY_HELPER_START = 'export function shopifyImageUrl('
WP_CONFIG = 'agency.config.json'
WP_MEDIA_MODULE = 'modules/media/media.php'
WEBP_QUALITY = 80

SHOPIFY_IMAGE_URL_FIX = '''export type ShopifyImageFormat = "webp" | "avif" | null;
/** Explicit modern format, so crawlers and Accept-less clients also get WebP. */
export const DEFAULT_IMAGE_FORMAT: ShopifyImageFormat = "webp";

export function shopifyImageUrl(
  url: string,
  width?: number,
  format: ShopifyImageFormat = DEFAULT_IMAGE_FORMAT,
): string {
  if (!width && !format) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!isShopifyImageHost(parsed.hostname)) return url;
  if (width) parsed.searchParams.set("width", String(width));
  if (format) parsed.searchParams.set("format", format);
  return parsed.toString();
}'''
SHOPIFY_GUARD = ('Before applying: HEAD one sample CDN URL with format=webp and no Accept header. If it is not image/webp, '
                 'skip this edit and add url(transform: {preferredContentType: WEBP}) to the image fields of the GraphQL '
                 'fragments instead.')

WP_WEBP_FILTER_HOOK = "            add_filter('wp_get_attachment_image_src', [$this, 'preferWebpSubSize'], 10, 4);"
WP_WEBP_FILTER_METHOD = '''
    /**
     * The largest WebP sub-size instead of a JPEG/PNG original when no sub-size was picked.
     *
     * @param array<int, mixed>|false $image
     * @return array<int, mixed>|false
     */
    public function preferWebpSubSize(mixed $image, int $attachmentId = 0, mixed $size = 'thumbnail', bool $icon = false): mixed
    {
        if (!is_array($image) || $icon || preg_match('/\\.webp$/i', (string) $image[0])) {
            return $image;
        }
        $meta = wp_get_attachment_metadata($attachmentId);
        $best = null;
        foreach ((array) ($meta['sizes'] ?? []) as $sub) {
            if (($sub['mime-type'] ?? '') === 'image/webp' && (!$best || (int) $sub['width'] > (int) $best['width'])) {
                $best = $sub;
            }
        }
        if (!$best) {
            return $image;
        }
        $url = str_replace(wp_basename((string) $image[0]), (string) $best['file'], (string) $image[0]);

        return [$url, (int) $best['width'], (int) $best['height'], true];
    }
'''


# ---------------------------------------------------------------- refs and their format
def _meta_property(row):
    return str(row.get('property') or row.get('name') or '').strip().lower()


def page_image_refs(ctx):
    """[{kind, url, served_type?, served_format?, asset_file?}] for every image source of the page, deduplicated."""
    refs = [dict(r) for r in ctx.get('image_refs') or [] if isinstance(r, dict) and r.get('url')]
    for image in ctx.get('images') or []:
        if isinstance(image, dict) and image.get('src'):
            refs.append({'kind': 'img', 'url': image.get('current_src') or image['src'],
                         **{k: image[k] for k in ('served_type', 'served_format', 'asset_file', 'resolved') if image.get(k)}})
    for row in ctx.get('meta_tags') or []:
        if isinstance(row, dict) and _meta_property(row) in OG_IMAGE_PROPERTIES and row.get('content'):
            refs.append({'kind': 'og_image', 'url': str(row['content']).strip()})
    for link in ctx.get('head_links') or []:
        rel = str((link or {}).get('rel') or '').lower().split() if isinstance(link, dict) else []
        if any('icon' in token for token in rel) and link.get('href'):
            refs.append({'kind': 'icon', 'url': str(link['href']).strip()})
    responses = ctx.get('image_responses') if isinstance(ctx.get('image_responses'), dict) else {}
    out, seen = [], set()
    for ref in refs:
        if str(ref['url']).startswith('data:') or (ref['kind'], ref['url']) in seen:
            continue
        seen.add((ref['kind'], ref['url']))
        served = responses.get(ref['url']) or responses.get(ref.get('resolved') or '')
        if isinstance(served, dict) and served.get('content_type') and not ref.get('served_type'):
            ref['served_type'] = served['content_type']
        out.append(ref)
    return out


def name_format(url):
    path = source_path(url)
    name = unquote(path.rstrip('/').rsplit('/', 1)[-1]).lower()
    ext = name.rsplit('.', 1)[-1] if '.' in name else None
    return 'jpg' if ext == 'jpeg' else ext


def ref_format(ref):
    """(format, how it was decided: served | param | name | unknown)."""
    if ref.get('served_format'):
        return str(ref['served_format']).lower().replace('jpeg', 'jpg'), 'served'
    mime = str(ref.get('served_type') or '').split(';')[0].strip().lower()
    if mime in FORMAT_BY_MIME:
        return FORMAT_BY_MIME[mime], 'served'
    try:
        param = (parse_qs(urlsplit(str(ref['url'])).query).get('format') or [''])[0].lower()
    except ValueError:
        param = ''
    if param in ('webp', 'avif'):
        return param, 'param'
    fmt = name_format(ref['url'])
    return (fmt, 'name') if fmt else (None, 'unknown')


# ---------------------------------------------------------------- where a non-modern image comes from
def _host(url, origin):
    try:
        parts = urlsplit(str(url))
        return (parts.hostname or urlsplit(str(origin or '')).hostname or '').lower(), unquote(parts.path or '/'), bool(parts.hostname)
    except ValueError:
        return '', str(url), False


def _is_own_host(host, absolute, origin):
    own = (urlsplit(str(origin or '')).hostname or '').lower()
    return not absolute or (own and host.removeprefix('www.') == own.removeprefix('www.')) or host in ('localhost', '127.0.0.1')


@lru_cache(maxsize=8)
def _raster_index(root):
    """{basename: [client-relative paths]} of the raster files under the asset roots of the checkout."""
    index = {}
    for current, dirs, files in os.walk(root):
        rel_dir = os.path.relpath(current, root)
        dirs[:] = [d for d in dirs if d not in edits.SKIP_DIRS and not d.startswith('.')
                   and not edits.is_generated(os.path.normpath(os.path.join(rel_dir, d)))]
        for name in files:
            rel = os.path.normpath(os.path.join(rel_dir, name))
            if name.rsplit('.', 1)[-1].lower() in RASTER and any(p.match(rel) for p in ASSET_ROOT_PATTERNS):
                index.setdefault(name, []).append(rel)
    return index


def repo_asset_for(root, ref, path):
    """The client-relative raster file a same-origin URL path is served from, or None."""
    if not root:
        return None
    asset = ref.get('asset_file')
    if asset and (Path(root) / asset).is_file():
        return asset
    if path.startswith('/app/mu-plugins/agency/'):
        path = '/modules/' + path[len('/app/mu-plugins/agency/'):]  # edit modules/, never the synced copy
    elif path.startswith('/app/themes/'):
        path = '/wordpress/site/web' + path
    candidates = _raster_index(str(root)).get(path.rsplit('/', 1)[-1]) or []
    suffix = path.lstrip('/')
    exact = [c for c in candidates if c == suffix or c.endswith('/' + suffix)]
    if exact:
        return min(exact, key=len)
    return candidates[0] if len(candidates) == 1 else None


def image_strategy(ctx, ref):
    """(strategy, repo file or None) for a non-modern image."""
    host, path, absolute = _host(ref.get('resolved') or ref['url'], ctx.get('origin'))
    if host in SHOPIFY_CDN_HOSTS or any(host.endswith('.' + h) for h in SHOPIFY_CDN_HOSTS) or \
            (host.endswith('.myshopify.com') and '/files/' in path) or '/cdn/shop/' in path:
        return 'shopify_cdn', None
    if any(p in path for p in WP_UPLOAD_PATHS):
        return 'wp_uploads', None
    if _is_own_host(host, absolute, ctx.get('origin')):
        asset = repo_asset_for(ctx.get('repo_root'), ref, path)
        if asset:
            return 'repo_asset', asset
        return 'unresolved', None
    return 'third_party', None


# ---------------------------------------------------------------- fixes
def _change(ctx, field, current, value, *, op, key, file=None, line=None, kind='literal', rationale, severity='major',
            applier='code', depends_on=(), anchor=None, extra=None, code=None, admin=None, asset=None):
    stable = stable_change_id('webp', field, file or key, anchor if anchor is not None else current, op)
    return change_operations.make_change(ctx, CHECK, field, current, value, op=op, rationale=rationale,
                                         target=edits.change_target(key, file, line=line, kind=kind), impact='high',
                                         requirement='webp', severity=severity, applier=applier, depends_on=depends_on,
                                         confidence=0.85, extra={'stable_id': stable, **(extra or {})}, code=code,
                                         admin=admin, asset=asset)


def repo_asset_changes(ctx, src):
    """`convert_asset` (next to the source, original kept) + one reference edit per grep hit of the basename."""
    root = ctx.get('repo_root')
    stem, _ext = os.path.splitext(src)
    dest = stem + '.webp'
    old_name, new_name = os.path.basename(src), os.path.basename(dest)
    changes = []
    depends = ()
    if not (Path(root) / dest).exists():
        convert = _change(ctx, 'images.format', src, dest, op='convert_asset', key='asset:' + src, kind='asset',
                          rationale=f'{old_name} is a {_ext.lstrip(".").upper()} file; ship WebP (quality {WEBP_QUALITY}) '
                                    'and keep the original', asset={'src': src, 'dest': dest, 'format': 'webp'})
        changes.append(convert)
        depends = (convert['id'],)
    for rel, line, _text in edits.grep_source(root, old_name):
        code = edits.line_edit(root, rel, line, lambda block: block.replace(old_name, new_name))
        if code is None:
            continue
        changes.append(_change(ctx, 'images.format.reference', code['old_snippet'], code['new_snippet'], op='set_text',
                               key=f'ref:{rel}:{line}:{old_name}', file=rel, line=code['line'], code=code,
                               severity='minor', depends_on=depends, extra={'v2_op': 'replace_snippet'},
                               rationale=f'Reference the converted {new_name} instead of {old_name}'))
    return changes


def shopify_helper_file(root):
    if edits.read_client_file(root, SHOPIFY_HELPER) is not None:
        return SHOPIFY_HELPER
    for rel, _line, _text in edits.grep_source(root, SHOPIFY_HELPER_START,
                                               [f for f in edits.source_files(root, ('.ts', '.tsx', '.js'))]):
        return rel
    return None


def shopify_cdn_change(ctx):
    """One site-scoped edit of shopifyImageUrl(): every CDN URL it builds (and every srcset candidate) asks for WebP."""
    root = ctx.get('repo_root')
    rel = shopify_helper_file(root) if root else None
    text = edits.read_client_file(root, rel) if rel else None
    if not text or SHOPIFY_HELPER_START not in text:
        return None
    if 'searchParams.set("format"' in text or "searchParams.set('format'" in text:
        return None
    start = text.index(SHOPIFY_HELPER_START)
    end = text.find('\n}', start)
    if end < 0:
        return None
    old = text[start:end + 2]
    code = edits.code_edit(root, rel, old, SHOPIFY_IMAGE_URL_FIX)
    if code is None:
        return None
    return _change(ctx, 'images.format.cdn', old, SHOPIFY_IMAGE_URL_FIX, op='set_text', key='site:shopify-image-format',
                   file=rel, line=code['line'], code=code, anchor=SHOPIFY_HELPER_START,
                   extra={'v2_op': 'replace_snippet', 'guard': SHOPIFY_GUARD},
                   rationale='Shopify CDN images are negotiated from the Accept header only; crawlers and Accept-less '
                             'clients (og:image, JSON-LD) get JPEG/PNG. An explicit format=webp in the one URL helper '
                             'covers every component and srcset candidate. ' + SHOPIFY_GUARD)


def wordpress_changes(ctx):
    """convert_webp on in agency.config.json, the WebP sub-size filter in modules/media, and the regenerate step."""
    root = ctx.get('repo_root')
    changes, depends = [], []
    config = edits.read_client_file(root, WP_CONFIG) if root else None
    match = re.search(r'"convert_webp"\s*:\s*false', config or '')
    if match:
        line = config[:match.start()].count('\n') + 1
        code = edits.line_edit(root, WP_CONFIG, line, lambda block: re.sub(r'("convert_webp"\s*:\s*)false', r'\1true', block))
        if code:
            change = _change(ctx, 'images.format.wp_config', 'convert_webp: false', 'convert_webp: true', op='set_json',
                             key='site:wp-convert-webp', file=WP_CONFIG, line=code['line'], code=code,
                             extra={'v2_op': 'replace_snippet', 'follow_up': 'bun bin/agency.mjs sync'},
                             rationale='modules/media already maps image/jpeg and image/png to image/webp through '
                                       'image_editor_output_format, but only when media.convert_webp is true. Run '
                                       '`bun bin/agency.mjs sync` after the edit.')
            changes.append(change)
            depends.append(change['id'])
    media = edits.read_client_file(root, WP_MEDIA_MODULE) if root else None
    hook_anchor = "add_filter('image_editor_output_format', [$this, 'webpOutputFormat'], 10, 3);"
    if media and 'wp_get_attachment_image_src' not in media and hook_anchor in media:
        line = media[:media.index(hook_anchor)].count('\n') + 1
        hook = edits.line_edit(root, WP_MEDIA_MODULE, line, lambda block: block + '\n' + WP_WEBP_FILTER_HOOK)
        closing = '\n}\n\n(new Plugin())->boot();'
        method = edits.code_edit(root, WP_MEDIA_MODULE, closing, '\n' + WP_WEBP_FILTER_METHOD.rstrip('\n') + closing) \
            if closing in media else None
        for field, code, why in (('images.format.wp_filter_hook', hook, 'Register the WebP sub-size filter with the WebP output format'),
                                 ('images.format.wp_filter', method, 'Serve the largest WebP sub-size when WordPress would '
                                                                    'fall back to the JPEG/PNG original')):
            if code:
                changes.append(_change(ctx, field, code['old_snippet'], code['new_snippet'], op='insert_node',
                                       key='site:' + field, file=WP_MEDIA_MODULE, line=code['line'], code=code,
                                       severity='minor', extra={'v2_op': 'insert_snippet'}, rationale=why))
    changes.append(_change(ctx, 'images.format.wp_regenerate', 'JPEG/PNG sub-sizes of existing attachments',
                           'WebP sub-sizes', op='admin_value', key='admin:wordpress:media:regenerate', kind='cms',
                           applier='admin_migration', depends_on=depends,
                           admin={'platform': 'wordpress', 'resource': 'media', 'handle': 'all-attachments',
                                  'field': 'sub_sizes', 'value': 'image/webp', 'command': 'wp media regenerate --yes',
                                  'where_in_admin': 'WP-CLI on the server (the owner runs it after the config change)'},
                           rationale='Existing attachments keep their JPEG/PNG sub-sizes until they are regenerated'))
    return changes


# ---------------------------------------------------------------- the check
ICON_NAME = re.compile(r'icon|favicon|apple-touch|mstile', re.I)


def referenced_repo_rasters(root):
    """Client-relative JPEG/PNG/GIF files under the asset roots that the source references by name (a component
    fallback, a PHP get_theme_file_uri(...)): images the page lens may not attribute to a page. Icons stay PNG."""
    out = []
    for name, paths in sorted(_raster_index(str(root)).items()):
        if ICON_NAME.search(name) or len(paths) != 1 or not edits.grep_source(root, name):
            continue
        out.append(paths[0])
    return out


def classify_refs(ctx):
    rows = []
    for ref in page_image_refs(ctx):
        fmt, how = ref_format(ref)
        row = {'kind': ref['kind'], 'url': ref['url'], 'format': fmt, 'format_source': how,
               'modern': fmt in MODERN if fmt else None}
        if fmt and fmt not in MODERN:
            row['strategy'], row['repo_file'] = image_strategy(ctx, ref)
        rows.append(row)
    return rows


def share_of(rows):
    known = [r for r in rows if r['modern'] is not None]
    return round(sum(r['modern'] for r in known) / len(known), 3) if known else None


def check_image_format(ctx, prior=None, writer=None):
    ctx = PageContext.of(ctx, prior or {})
    rows = classify_refs(ctx)
    bad = [r for r in rows if r['modern'] is False]
    changes, advice, seen_assets = [], [], set()
    strategies = {r['strategy'] for r in bad}
    for row in bad:
        if row['strategy'] == 'repo_asset' and row['repo_file'] not in seen_assets:
            seen_assets.add(row['repo_file'])
            changes += repo_asset_changes(ctx, row['repo_file'])
    site_wide = getattr(ctx, 'reports_site_wide_items', None)
    if ctx.get('repo_root') and callable(site_wide) and site_wide():
        for src in referenced_repo_rasters(ctx.get('repo_root')):
            if src not in seen_assets:
                seen_assets.add(src)
                changes += repo_asset_changes(ctx, src)
    if 'shopify_cdn' in strategies:
        change = shopify_cdn_change(ctx)
        if change:
            changes.append(change)
        else:
            advice.append(change_operations.advice(ctx, CHECK, 'images.format.cdn', 'Shopify CDN images are not '
                                                   'requested as WebP: add format=webp to the CDN URLs or request '
                                                   'url(transform: {preferredContentType: WEBP}) in the Storefront API.',
                                                   impact='high', evidence=[r['url'] for r in bad if r['strategy'] == 'shopify_cdn'][:10]))
    if 'wp_uploads' in strategies:
        changes += wordpress_changes(ctx)
    for strategy, text in (('third_party', 'served by a third party; ask the provider for WebP/AVIF or self-host them'),
                           ('unresolved', 'not found in the client source; convert them where they are produced')):
        urls = [r['url'] for r in bad if r['strategy'] == strategy]
        if urls:
            advice.append(change_operations.advice(ctx, CHECK, 'images.format.' + strategy,
                                                   f'{len(urls)} JPEG/PNG/GIF image(s) are {text}.', impact='low',
                                                   evidence=urls[:10]))
    first_party = [r for r in rows if r.get('strategy') != 'third_party']
    data = {'total': len(rows), 'modern': sum(1 for r in rows if r['modern']), 'share': share_of(rows),
            'share_first_party': share_of(first_party), 'refs': rows,
            'by_strategy': {s: sum(1 for r in bad if r['strategy'] == s) for s in sorted(strategies)}}
    return check_result(data=data, changes=changes, advice=advice)


class ModernImageFormatCheck(BaseSeoCheck):
    """Check: every image the page uses is served as WebP or AVIF (deterministic, requirement `webp`)."""

    name = 'image_format'
    skill = 'image-format'
    seo_category = 'technical'
    uses_model = False
    depends_on = ()

    def run(self, ctx, prior, writer):
        return check_image_format(ctx, prior, writer)
