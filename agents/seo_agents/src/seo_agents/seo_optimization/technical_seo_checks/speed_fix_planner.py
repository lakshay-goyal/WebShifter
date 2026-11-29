"""SpeedFixPlanner (spec D2): speed findings become C1 code changes, matched to the client's real source.

Site level: `plan(repo_root, model_pages, bundles=None)` -> {'changes': [C1 records], 'findings': [static/advice rows]}.
A rule emits a `change` only when its detection matches the source AND the fix is not already present; otherwise the
finding stays advice. Every rule checks "already done" first, so a client that already has font-display swap, eager
LCP images and sized images gets nothing for those rules.

Rules (check id 'speed_fixes'; each finding / change carries evidence.rule):

    preconnect_image_cdn   Hydrogen root.tsx links() lacks a preconnect to cdn.shopify.com     -> insert_node
                           WordPress: a measured CDN image host not in performance.add_preconnect -> replace_snippet
    lcp_priority           measured LCP <img> not eager / not priority-hinted, tag found in JSX  -> set_attr
    unsized_media          measured CLS culprit / LCP <img> without width+height, src={X.url}    -> set_attr
                           (static: unsized raw <img> -> finding only)
    lazy_offscreen         measured offscreen-images item whose tag has no loading attr          -> set_attr
    font_display           CSS @font-face without font-display                                   -> replace_snippet
    route_js_budget        bundles.json route over the script budget (noindex routes report_only) -> finding
    wp_lcp_gallery         Woo main gallery image not fetchpriority=high (no filter in the theme) -> insert_snippet
    wp_defer_product_js    agency-product enqueued without the defer strategy                    -> replace_snippet
    wp_block_css           dequeueWooBlockStyles already guards cart/checkout, flag still off    -> replace_snippet
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit

from seo_agents.seo_optimization.technical_seo_checks import client_source
from seo_agents.seo_optimization.technical_seo_checks.c1_records import code_change, snippet_at

CHECK_ID = 'speed_fixes'
SHOPIFY_CDN = 'https://cdn.shopify.com'
DEVICES = ('mobile', 'desktop')
LINKS_HEADER = re.compile(r'export const links[^=\n]*=\s*\(\)\s*=>\s*\[\n')
ATTR = lambda name: re.compile(r'(?<![\w-])' + name + r'\s*=')  # noqa: E731


def jsx_img_tags(text):
    """(start, end, tag text) of every raw `<img ...>` / `<img ... />` in JSX/HTML, braces respected."""
    out = []
    for match in re.finditer(r'<img\b', text):
        depth, i = 0, match.end()
        while i < len(text):
            ch = text[i]
            if ch == '{':
                depth += 1
            elif ch == '}':
                depth -= 1
            elif ch == '>' and depth == 0:
                out.append((match.start(), i + 1, text[match.start():i + 1]))
                break
            i += 1
    return out


WP_IMG_TAG = re.compile(r'<img\b(?:<\?.*?\?>|[^>])*>', re.S)  # PHP echoes inside the tag do not end it
BLOCK_ATTRS = re.compile(r'<!--\s*wp:[\w/-]+\s*(\{.*?\})?\s*/?-->', re.S)


def has_attr(tag, *names):
    return any(ATTR(name).search(tag) for name in names)


def _line_of(text, offset):
    return text[:offset].count('\n') + 1


def _close(tag):
    return tag.endswith('/>')


def _add_attrs(tag, attrs):
    """Insert `attrs` (text) before the tag's closing `/>` or `>`, keeping its indentation style."""
    body = tag[:-2] if _close(tag) else tag[:-1]
    trailing = '/>' if _close(tag) else '>'
    stripped = body.rstrip()
    gap = body[len(stripped):]
    lines = stripped.split('\n')
    if len(lines) > 1:  # multi-line tag: one attribute per line, same indent as the previous attribute
        indent = re.match(r'\s*', lines[-1]).group(0)
        addition = ''.join('\n' + indent + a for a in attrs)
    else:
        addition = ''.join(' ' + a for a in attrs)
    return stripped + addition + (gap or (' ' if trailing == '/>' else '')) + trailing


def _src_object(tag):
    """'image' for src={image.url} / src={image?.url}; None otherwise."""
    match = re.search(r'\bsrc=\{\s*([A-Za-z_$][\w$.]*?)\??\.url\s*\}', tag)
    return match.group(1) if match else None


def _class_tokens(snippet):
    match = re.search(r'class="([^"]+)"', snippet or '')
    return match.group(1).split() if match else []


class SpeedFixPlanner:
    name = CHECK_ID

    def __init__(self, repo_root, platform=None):
        self.root = repo_root
        self.platform = platform or client_source.detect_platform(repo_root)
        self.changes, self.findings = [], []

    # ----------------------------------------------------------------- entry
    def plan(self, model_pages=(), bundles=None):
        model_pages = list(model_pages or [])
        if self.platform == 'shopify-hydrogen':
            app = client_source.hydrogen_app_dir(self.root)
            self.files = client_source.source_files(self.root, app.rsplit('/app', 1)[0] if app else '',
                                                    ('.tsx', '.jsx', '.ts', '.css'))
            self.preconnect_hydrogen(app)
            self.measured_image_rules(model_pages)
            self.static_image_findings()
            self.font_display()
            self.route_js_budget(bundles)
        elif self.platform == 'wordpress':
            self.layout = client_source.wordpress_layout(self.root)
            theme = self.layout.get('theme')
            self.files = client_source.source_files(self.root, theme, ('.php', '.css', '.json')) if theme else []
            self.wp_static_image_findings(theme)
            self.wp_lcp_gallery_and_defer()
            self.wp_block_css()
            self.wp_preconnect(model_pages)
            self.font_display()
        self.lighthouse_ci_seo()
        return {'check': CHECK_ID, 'platform': self.platform, 'changes': self.changes, 'findings': self.findings}

    def lighthouse_ci_seo(self):
        """Add the SEO category to the client's Lighthouse CI and gate it at 0.95 (boilerplate: same edit upstream)."""
        rel = 'packages/verify/lighthouserc.json'
        text = client_source.read_text(self.root, rel)
        cats = re.search(r'"onlyCategories":\s*\[[^\]]*\]', text or '')
        if not text or not cats or '"seo"' in cats.group(0):
            return
        old = cats.group(0)
        inner = old[old.index('[') + 1:old.rindex(']')]
        last = inner.rstrip()
        new = old.replace(inner, last + ',' + (re.search(r'\n[ \t]*', inner).group(0) if '\n' in inner else ' ')
                          + '"seo"' + inner[len(last):], 1)
        first = code_change(rule='lhci_seo_category', repo_root=self.root, file=rel, old_snippet=old, new_snippet=new,
                            op='set_json', field='ci.collect.settings.onlyCategories', requirement='speed',
                            rationale='Lighthouse CI runs no SEO category; add it (same edit for the boilerplate copy, '
                                      'noted upstream).')
        self.changes.append(first)
        acc = re.search(r'([ \t]*)"categories:accessibility":', text)
        if acc and text.count(acc.group(0)) == 1:
            indent = acc.group(1)
            gate = (f'{indent}"categories:seo": ["error", {{ "minScore": 0.95, "aggregationMethod": "pessimistic" }}],\n')
            self.changes.append(code_change(
                rule='lhci_seo_category', repo_root=self.root, file=rel, old_snippet=acc.group(0),
                new_snippet=gate + acc.group(0), op='set_json', field='ci.assert.assertMatrix[0].categories:seo',
                depends_on=[first['id']], rationale='Gate the SEO category at 0.95 next to accessibility.'))

    def _finding(self, rule, message, file=None, line=None, severity='minor', **extra):
        self.findings.append({'check': CHECK_ID, 'rule': rule, 'file': file, 'line': line, 'severity': severity,
                              'message': message, **extra})

    # ----------------------------------------------------------------- Hydrogen
    def preconnect_hydrogen(self, app):
        rel = f'{app}/root.tsx' if app else None
        text = client_source.read_text(self.root, rel) if rel else None
        if not text:
            return
        if 'preconnect' in text and 'cdn.shopify.com' in text:
            return
        header = LINKS_HEADER.search(text)
        if not header:
            self._finding('preconnect_image_cdn', 'root.tsx has no links() array to add the cdn.shopify.com preconnect to',
                          rel, severity='info')
            return
        next_line = text[header.end():].split('\n', 1)[0]
        indent = re.match(r'\s*', next_line).group(0) or '  '
        old = header.group(0)
        new = old + f'{indent}{{ rel: "preconnect", href: "{SHOPIFY_CDN}" }},\n'
        self.changes.append(code_change(
            rule='preconnect_image_cdn', repo_root=self.root, file=rel, old_snippet=old, new_snippet=new, op='insert_node',
            field='head.links', severity='minor',
            rationale='Product and collection images are served from cdn.shopify.com; a preconnect in links() opens '
                      'the connection before the first image request (no crossOrigin: images are fetched without CORS).'))

    def _tags(self):
        for rel, text in self.files:
            if rel.endswith(('.tsx', '.jsx')):
                for start, end, tag in jsx_img_tags(text):
                    yield rel, text, start, tag

    def _find_tag(self, snippet):
        """The unique JSX <img> tag matching a Lighthouse node snippet (by its class tokens), or None."""
        tokens = [t for t in _class_tokens(snippet) if len(t) > 2]
        if not tokens:
            return None
        hits = [(rel, text, start, tag) for rel, text, start, tag in self._tags()
                if all(t in tag for t in tokens[:2])]
        return hits[0] if len(hits) == 1 else None

    def measured_image_rules(self, model_pages):
        done = set()
        for page in model_pages:
            perf = page.get('performance') if isinstance(page.get('performance'), dict) else {}
            for device in DEVICES:
                lab = perf.get(device) or {}
                if lab.get('status') not in {'success', 'partial'}:
                    continue
                element = lab.get('lcp_element') or {}
                discovery = lab.get('lcp_discovery') or {}
                if element.get('snippet', '').startswith('<img') and (discovery.get('eagerly_loaded') is False
                                                                       or discovery.get('priority_hinted') is False):
                    self._lcp_priority(page, element, discovery, done)
                culprits = [c for c in lab.get('layout_shift_culprits') or [] if (c.get('snippet') or '').startswith('<img')]
                for opp in lab.get('opportunities') or []:
                    if opp.get('id') == 'unsized-images':
                        culprits += [{'snippet': i.get('snippet') or ''} for i in opp.get('items') or [] if i.get('snippet')]
                for culprit in culprits:
                    self._unsized(page, culprit, done)
                for opp in lab.get('opportunities') or []:
                    if opp.get('id') == 'offscreen-images':
                        self._offscreen(page, opp, done)

    def _lcp_priority(self, page, element, discovery, done):
        hit = self._find_tag(element.get('snippet'))
        if not hit:
            self._finding('lcp_priority', f'LCP image on {page["url"]} is not prioritized, and its tag was not found '
                          'uniquely in the source', severity='major', selector=element.get('selector'))
            return
        rel, text, start, tag = hit
        if has_attr(tag, 'priority', 'fetchPriority') and not re.search(r'loading\s*=\s*"lazy"', tag):
            return
        if (rel, start, 'lcp') in done:
            return
        done.add((rel, start, 'lcp'))
        new = re.sub(r'\s+loading\s*=\s*"lazy"', '', tag)
        new = _add_attrs(new, [a for a in ('loading="eager"', 'fetchPriority="high"')
                               if not has_attr(new, a.split('=')[0])])
        self.changes.append(code_change(
            rule='lcp_priority', repo_root=self.root, file=rel, old_snippet=tag, new_snippet=new, op='set_attr',
            field='img.fetchpriority', severity='major', page_ids=[page.get('id') or page['url']],
            evidence={'lcp_discovery': discovery, 'selector': element.get('selector')},
            rationale='The LCP image is lazy or not priority-hinted (Lighthouse lcp_discovery); eager + fetchPriority=high '
                      'starts it with the HTML.'))

    def _unsized(self, page, culprit, done):
        hit = self._find_tag(culprit.get('snippet'))
        if not hit:
            return
        rel, text, start, tag = hit
        if has_attr(tag, 'width') and has_attr(tag, 'height'):
            return
        obj = _src_object(tag)
        if not obj or (rel, start, 'size') in done:
            self._finding('unsized_media', f'{rel}:{_line_of(text, start)} <img> shifts layout on {page["url"]} and has '
                          'no width/height; its image object is unknown, so set the intrinsic size by hand',
                          rel, _line_of(text, start), severity='major')
            return
        done.add((rel, start, 'size'))
        attrs = [a for a in (f'width={{{obj}.width ?? undefined}}', f'height={{{obj}.height ?? undefined}}')
                 if not has_attr(tag, a.split('=')[0])]
        self.changes.append(code_change(
            rule='unsized_media', repo_root=self.root, file=rel, old_snippet=tag, new_snippet=_add_attrs(tag, attrs),
            op='set_attr', field='img.size', severity='major', page_ids=[page.get('id') or page['url']],
            evidence={'culprit': culprit.get('snippet')},
            rationale='The image is a layout-shift culprit without width/height; the Storefront image object carries '
                      'its intrinsic size, so the browser can reserve the box.'))

    def _offscreen(self, page, opp, done):
        for item in opp.get('items') or []:
            name = urlsplit(item.get('url') or '').path.rsplit('/', 1)[-1]
            if not name:
                continue
            hits = [(rel, text, start, tag) for rel, text, start, tag in self._tags() if name in tag]
            if len(hits) != 1:
                continue
            rel, text, start, tag = hits[0]
            if has_attr(tag, 'loading', 'priority', 'fetchPriority') or (rel, start, 'lazy') in done:
                continue
            done.add((rel, start, 'lazy'))
            self.changes.append(code_change(
                rule='lazy_offscreen', repo_root=self.root, file=rel, old_snippet=tag,
                new_snippet=_add_attrs(tag, ['loading="lazy"', 'decoding="async"']), op='set_attr', field='img.loading',
                page_ids=[page.get('id') or page['url']], evidence={'url': item.get('url')},
                rationale='Lighthouse lists this image as offscreen at load; lazy loading defers it.'))

    def static_image_findings(self):
        """Source-only facts (no measurement needed), reported in performance/summary.md; never a change."""
        for rel, text, start, tag in self._tags():
            sized = has_attr(tag, 'width') and has_attr(tag, 'height')
            if not sized and not re.search(r'aspect-|object-cover|absolute|inset-0|\bfill\b', tag):
                self._finding('unsized_media', '<img> without width and height (possible layout shift; a change is '
                              'proposed only when a measurement names it a culprit)', rel, _line_of(text, start))
            if not has_attr(tag, 'loading', 'priority', 'fetchPriority'):
                self._finding('lazy_offscreen', '<img> without a loading attribute (lazy below the fold, eager for the '
                              'LCP image)', rel, _line_of(text, start), severity='info')

    def font_display(self):
        for rel, text in self.files:
            if '@font-face' not in text:
                continue
            if rel.endswith('.css'):
                for block in re.finditer(r'@font-face\s*\{[^}]*\}', text):
                    body = block.group(0)
                    if 'font-display' in body:
                        continue
                    new = body[:-1].rstrip() + '\n  font-display: swap;\n}'
                    self.changes.append(code_change(
                        rule='font_display', repo_root=self.root, file=rel, old_snippet=body, new_snippet=new,
                        field='css.font-display', rationale='@font-face without font-display hides text while the '
                                                            'font loads; swap shows the fallback first.'))
            elif 'font-display' not in text and 'fontDisplay' not in text:
                self._finding('font_display', '@font-face is generated here without font-display: add font-display: '
                              'swap to the generated rule', rel, snippet_at(text, '@font-face'))

    def route_js_budget(self, bundles):
        for route in (bundles or {}).get('routes') or []:
            if route.get('status') != 'fail':
                continue
            self._finding('route_js_budget', f'route {route.get("id")} ships {route.get("gzip_bytes")} B gzip JS, over '
                          f'the {bundles.get("budget_bytes")} B budget' + (' (noindex route: reported only)'
                                                                           if route.get('report_only') else
                                                                           '; move interaction-only UI behind lazy()'),
                          route.get('module'), severity='info' if route.get('report_only') else 'major',
                          report_only=bool(route.get('report_only')))

    # ----------------------------------------------------------------- WordPress
    def wp_static_image_findings(self, theme):
        """Unsized raw <img> in block templates, parts and patterns (.html / .php): source-only facts, never a change.
        A core image block whose attributes carry width and height is sized (WordPress renders them)."""
        if not theme:
            return
        for rel, text in client_source.source_files(self.root, theme, ('.html', '.php')):
            for match in WP_IMG_TAG.finditer(text):
                tag = match.group(0)
                if has_attr(tag, 'width') and has_attr(tag, 'height'):
                    continue
                opener = text.rfind('<!-- wp:', 0, match.start())
                block = BLOCK_ATTRS.match(text, opener) if opener >= 0 else None
                if block and '"width"' in (block.group(1) or '') and '"height"' in (block.group(1) or ''):
                    continue
                self._finding('unsized_media', '<img> without width and height (possible layout shift); set the '
                              'intrinsic size on the tag or the image block', rel, _line_of(text, match.start()))

    def wp_lcp_gallery_and_defer(self):
        theme = self.layout.get('theme')
        rel = f'{theme}/inc/storefront.php' if theme else None
        text = client_source.read_text(self.root, rel) if rel else None
        if not text:
            return
        enqueue = re.search(r"wp_enqueue_script\('agency-product',[^\n]*\);", text)
        if 'woocommerce_gallery_image_html_attachment_image_params' not in text and enqueue:
            old = enqueue.group(0)
            filter_php = ("add_filter('woocommerce_gallery_image_html_attachment_image_params', static function "
                          "(array $params, int $id, $size, bool $main): array {\n"
                          "    if ($main && is_product()) { $params['fetchpriority'] = 'high'; $params['loading'] = 'eager'; }\n"
                          "    return $params;\n}, 10, 4);\n\n")
            func_start = text.rfind('\nadd_action(', 0, enqueue.start())
            anchor = text[func_start + 1:text.index('\n', func_start + 1) + 1] if func_start >= 0 else None
            if anchor and snippet_at(text, anchor):
                self.changes.append(code_change(
                    rule='wp_lcp_gallery', repo_root=self.root, file=rel, old_snippet=anchor,
                    new_snippet=filter_php + anchor, op='insert_snippet', field='img.fetchpriority', severity='major',
                    rationale='The product page LCP is the main Woo gallery image; WooCommerce gives it no '
                              'fetchpriority, so the documented gallery filter makes it eager and high priority.'))
        if enqueue and "'strategy'" not in enqueue.group(0):
            old = enqueue.group(0)
            new = re.sub(r",\s*true\);$", ", ['in_footer' => true, 'strategy' => 'defer']);", old)
            if new != old:
                self.changes.append(code_change(
                    rule='wp_defer_product_js', repo_root=self.root, file=rel, old_snippet=old, new_snippet=new,
                    field='script.strategy', rationale='agency-product has no dependents, so the WP 6.3+ defer '
                                                       'strategy is safe and keeps it off the critical path.'))

    def wp_block_css(self):
        perf_rel, config_rel = self.layout.get('performance'), self.layout.get('config')
        perf = client_source.read_text(self.root, perf_rel) if perf_rel else None
        config = client_source.read_text(self.root, config_rel) if config_rel else None
        if not perf or not config or 'function dequeueWooBlockStyles' not in perf:
            return
        body = perf[perf.index('function dequeueWooBlockStyles'):][:900]
        guarded = 'isCommercePrivatePage' in body or 'is_cart' in body
        flag = re.search(r'"disable_woocommerce_blocks_css"\s*:\s*false', config)
        if not flag:
            return
        if not guarded:
            self._finding('wp_block_css', 'dequeueWooBlockStyles() would also strip cart/checkout block styles; add an '
                          'is_cart()/is_checkout() early return before turning the flag on', perf_rel, severity='info')
            return
        self.changes.append(code_change(
            rule='wp_block_css', repo_root=self.root, file=config_rel, old_snippet=flag.group(0),
            new_snippet=flag.group(0).replace('false', 'true'), op='set_json',
            field='settings.performance.disable_woocommerce_blocks_css',
            rationale='dequeueWooBlockStyles() already skips cart/checkout/account pages, so wc-block CSS can be '
                      'dropped from every other page.'))

    def wp_preconnect(self, model_pages):
        config_rel = self.layout.get('config')
        config = client_source.read_text(self.root, config_rel) if config_rel else None
        if not config:
            return
        hosts = set()
        for page in model_pages:
            for image in page.get('images') or []:
                src = (image.get('src') or image.get('url') or '') if isinstance(image, dict) else ''
                host = urlsplit(src).netloc
                if host and urlsplit(page.get('http', {}).get('final_url') or '').netloc not in {host, ''}:
                    hosts.add(host)
        empty = re.search(r'"add_preconnect"\s*:\s*\[\s*\]', config)
        if hosts and empty:
            values = ', '.join(f'"https://{h}"' for h in sorted(hosts)[:2])
            self.changes.append(code_change(
                rule='preconnect_image_cdn', repo_root=self.root, file=config_rel, old_snippet=empty.group(0),
                new_snippet=f'"add_preconnect": [{values}]', op='set_json', field='settings.performance.add_preconnect',
                rationale='Images on the crawled pages come from another host; performance.php prints a preconnect '
                          'for each add_preconnect entry.'))


def plan_speed_fixes(repo_root, model_pages=(), bundles=None, platform=None):
    return SpeedFixPlanner(repo_root, platform).plan(model_pages, bundles)
