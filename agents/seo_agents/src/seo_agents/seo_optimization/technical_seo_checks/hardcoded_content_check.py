"""Hard-coded content check (spec C3, deterministic): merchant data written into the client source instead of the
admin (Shopify metaobject / product fields, WordPress options), and an active prototype catalog.

The flow, for a Shopify (Hydrogen) or WordPress client checkout (ctx['repo_root'], read only):

    1. allowlists          editability.json engineering-invariant exceptions (path, line, sha256), agency_owned paths,
                           and the microcopy strings of the locale / theme string files (app/locales/*.json,
                           app/lib/strings.ts, languages/*.po, theme.json customTemplates titles). Those files are
                           never scanned.
    2. source scan         (once per run, on the page marked site_items_owner) the storefront app or the block theme,
                           line by line, through the typed classifiers below (source: seo), plus the harness audit's
                           `context/evidence/editability-report.json` findings when present (source: harness).
                           Findings are deduplicated by (path, line), the more severe one wins.
    3. provenance          this page's served values whose exploration edit kind is `literal` / `prop` (PageContext
                           heading records and section blocks) join the scan on the owner page and are listed in
                           `data.provenance_literals` on every page.
    4. prototype catalog   prototype_catalog_status(root, ctx): an `x-prototype-catalog` response header, PROTOTYPE_CATALOG=1
                           without PRIVATE_STOREFRONT_API_TOKEN, or catalog rasters + the generated records file.
                           Active -> one `critical` site finding (major with ctx['allow_prototype']) and
                           data.outcome 'blocked (prototype catalog active)'.
    5. fixes               every finding becomes a `code` change binding the template to an admin field and an
                           `admin_migration` change holding the value (depends_on the code change). Hydrogen binds to the
                           settings metaobject (one new SETTINGS_DEFAULTS key per value, one shared insert change);
                           WordPress binds blocks to the `agency/site-content` Block Bindings source (one new module
                           file). A localhost URL is a code-only fix. The prototype catalog is an admin migration listing
                           every product to import plus a code change turning PROTOTYPE_CATALOG off in .env.example.

Classifiers (each a regex plus a context guard): price (major), phone (major), email (major), address (major),
store-policy claim (major), product name (major), image path (major), localhost URL (critical), long copy (minor).
Inline UI strings of <= 4 words are microcopy: one `hardcoded.microcopy` advice (info), "move to the locale file".
"""

from __future__ import annotations

from dataclasses import dataclass, field
import glob
import hashlib
import json
from pathlib import Path
import re
import shlex

from seo_agents.seo_optimization.change_proposals import change_operations, change_record_v2
from seo_agents.seo_optimization.change_proposals.page_change_proposals import make_change
from seo_agents.seo_optimization.seo_check_framework.base_seo_check import BaseSeoCheck, check_result
from seo_agents.seo_optimization.seo_check_framework.page_context import PageContext
from seo_agents.seo_optimization.technical_seo_checks import client_source

HARDCODED_CHECK_NAME = 'hardcoded'
REQUIREMENT = 'hardcoded'
SHOPIFY_SCRIPT = 'context/seo/admin-migration/shopify-import.mjs'
WORDPRESS_SCRIPT = 'context/seo/admin-migration/wordpress-commands.sh'
MAX_FIXED_FINDINGS = 40       # findings turned into change pairs per run (the rest are listed in data.findings)
MAX_LISTED_FINDINGS = 200
PROTOTYPE_BLOCKED = 'blocked (prototype catalog active)'
# Hydrogen is a CMS family for this check (spec C3). codebase_exploration's CMS_FAMILIES (edit_insertion_points.py)
# does not list it yet; this SO-side constant stands in until exploration adds it.
CMS_FAMILIES = frozenset({'shopify-theme', 'shopify-hydrogen', 'wordpress-theme'})
PROVENANCE_EDIT_KINDS = frozenset({'literal', 'prop'})
SEVERITY_RANK = {'critical': 0, 'major': 1, 'minor': 2, 'info': 3}

# ---------------------------------------------------------------- classifiers
PRICE = re.compile(r'(?:₹|\bRs\.?|\bINR|\$|€|£)\s?\d[\d,]*(?:\.\d{1,2})?(?!\s*[{\w])')
PHONE = re.compile(r'(?<![\w#.])\+?\d[\d\s-]{8,}\d(?![\w.])')
EMAIL = re.compile(r'\b[\w.+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b')
STREET = re.compile(r'\b(?:road|rd\.?|street|st\.|avenue|ave\.?|lane|marg|nagar|sector|plot|floor|suite|building|'
                    r'boulevard|blvd|highway|industrial area|phase)\b', re.I)
POSTCODE = re.compile(r'(?<!\d)(?:[1-9]\d{2}\s?\d{3}|\d{5}(?:-\d{4})?)(?!\d)')
PLACEHOLDER_EMAIL = re.compile(r'@(?:[\w-]+\.)*example\.[a-z]+$|\.(?:test|invalid|example|localhost)$', re.I)
LOCALHOST = re.compile(r'https?://(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?[^\s"\'<>)`]*')
IMAGE_SRC = re.compile(r'(?:\bsrc=\{?\s*|url\(\s*)["\']?(/[^"\'()\s{}]+\.(?:png|jpe?g|webp|avif|gif))["\']?', re.I)
POLICY = re.compile(r'\b(?:tax(?:es)?|shipping|delivery|deliver(?:ed|s)?|returns?|refunds?|warranty|guarantee[ds]?|'
                    r'exchange|cash on delivery|cod|dispatch(?:ed)?|gst|vat|emi|installments?)\b', re.I)
ICON_NAME = re.compile(r'icon|favicon|sprite|apple-touch|placeholder', re.I)

TEXT_NODE = re.compile(r'>([^<>{}]*[A-Za-z][^<>{}]*)<')
ATTRIBUTE = re.compile(r'\b([a-zA-Z][\w-]*)=(["\'])([^"\'{}]*[A-Za-z][^"\'{}]*)\2')
OBJECT_PROP = re.compile(r'\b([A-Za-z_]\w*)\s*:\s*(["\'`])([^"\'`$]*[A-Za-z][^"\'`$]*)\2')
I18N_CALL = re.compile(r'\b(?:__|_e|_x|esc_html__|esc_attr__|esc_html_e|esc_attr_e|t)\(\s*(["\'])([^"\']+)\1')
CONTENT_ATTRIBUTES = frozenset({'title', 'alt', 'label', 'heading', 'subtitle', 'description', 'text', 'body', 'copy',
                                'eyebrow', 'caption', 'note', 'message', 'cta', 'tagline', 'intro', 'summary',
                                'content', 'placeholder', 'aria-label', 'value'})
MICROCOPY_ATTRIBUTES = frozenset({'aria-label', 'placeholder', 'alt', 'label', 'title', 'value', 'cta'})
CODE_LINE = re.compile(r'^\s*(?://|/\*|\*|\{/\*|#(?!\s*[A-Z][a-z])|import\b|export\s+(?:type|interface)\b|'
                       r'interface\b|type\s+\w+\s*=|throw\b|console\.|logger\.|@media|@import)')
SKIP_LINE = re.compile(r'\bthrow\b|new Error\(|console\.|\.test\(|RegExp\(|\.replace\(|\.match\(|gql\(|graphql|'
                       r'data-testid|process\.env')
WORD = re.compile(r"^[A-Za-z][A-Za-z'’]*[.,!?;:…]*$|^\d[\d,.]*[.,!?;:]*$|^[&—–-]$")

LONG_COPY_PATH = re.compile(r'(?:^|/)(?:routes|sections|patterns|templates|parts|pages)/|(?:^|/)(?:home|index)\.'
                            r'(?:tsx|jsx|php|html)$')
# Agency showcase / dev routes (component galleries, design previews) and generated or formatter files.
HYDROGEN_EXCLUDED = re.compile(r'(?:^|/)(?:prototype-catalog|design-preview|design-system|__tests__|fixtures)(?:/|$)|'
                               r'(?:^|/)routes/(?:sections|design-system|design-preview|styleguide|playground)\.tsx$|'
                               r'\.generated\.|\.d\.ts$|(?:^|/)money\.ts$|(?:^|/)entry\.(?:server|client)\.tsx$')
DATA_MODULE_PATH = re.compile(r'(?:^|/)(?:lib|data|content|config)/')
WORDPRESS_EXCLUDED = re.compile(r'(?:^|/)(?:languages|vendor|node_modules|assets/(?:fonts|vendor))(?:/|$)|'
                                r'(?:^|/)(?:sections|patterns|templates)/(?:design-system|styleguide)\.(?:php|html)$')
HYDROGEN_SUFFIXES = ('.tsx', '.jsx', '.ts')
WORDPRESS_SUFFIXES = ('.php', '.html')

KIND_SEVERITY = {'localhost_url': 'critical', 'price': 'major', 'phone': 'major', 'email': 'major', 'address': 'major',
                 'policy_claim': 'major', 'product_name': 'major', 'image_path': 'major', 'long_copy': 'minor',
                 'presentation_text': 'minor'}
KIND_KEY_SUFFIX = {'price': 'price', 'phone': 'phone', 'email': 'email', 'address': 'address', 'policy_claim': 'note',
                   'product_name': 'product_title', 'image_path': 'image', 'long_copy': 'text', 'presentation_text': 'text'}
KIND_LABEL = {'localhost_url': 'localhost URL', 'price': 'price / currency', 'phone': 'phone number', 'email': 'email',
              'address': 'postal address', 'policy_claim': 'store-policy claim', 'product_name': 'product name',
              'image_path': 'image path', 'long_copy': 'long copy', 'presentation_text': 'presentation text'}


@dataclass
class Finding:
    """One hard-coded value at a client file line."""
    path: str
    line: int
    kind: str
    text: str
    role: str = 'text'
    sources: list = field(default_factory=lambda: ['seo'])

    @property
    def severity(self):
        return KIND_SEVERITY[self.kind]

    def summary(self):
        return {'path': self.path, 'line': self.line, 'kind': self.kind, 'severity': self.severity,
                'source': '+'.join(self.sources), 'text': self.text[:160]}


@dataclass
class Allowlist:
    exceptions: set = field(default_factory=set)       # {(path, line, sha256 | None)}
    agency_paths: tuple = ()
    microcopy: set = field(default_factory=set)        # lowercased strings of the locale / theme string files
    string_files: tuple = ()                           # client-relative locale / string files

    def allows(self, path, line_number, line_text):
        if any(path == p or path.startswith(p.rstrip('/') + '/') for p in self.agency_paths):
            return True
        if path in self.string_files:
            return True
        digest = hashlib.sha256(line_text.encode('utf-8')).hexdigest()
        return (path, line_number, None) in self.exceptions or (path, line_number, digest) in self.exceptions


# ---------------------------------------------------------------- reading the client
def read_json_file(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def platform_of(ctx, root):
    """'shopify' | 'wordpress' | None: the fingerprint first, then the checkout layout."""
    found = change_record_v2.client_platform(ctx)
    if found:
        return found
    detected = client_source.detect_platform(root) if root else None
    return {'shopify-hydrogen': 'shopify', 'wordpress': 'wordpress'}.get(detected)


def bounded_glob(root, pattern, limit=200):
    out = []
    for name in glob.iglob(str(Path(root) / pattern), recursive=False):
        out.append(Path(name))
        if len(out) >= limit:
            break
    return sorted(out)


def _rel(root, path):
    return Path(path).relative_to(root).as_posix()


def flatten_strings(value, out):
    if isinstance(value, str):
        out.add(value.strip().lower())
    elif isinstance(value, dict):
        for v in value.values():
            flatten_strings(v, out)
    elif isinstance(value, list):
        for v in value:
            flatten_strings(v, out)
    return out


def read_allowlist(root):
    """The editability contract's exceptions and agency_owned paths plus the locale / theme string files."""
    root = Path(root)
    allow = Allowlist()
    contract = read_json_file(root / 'context/design/editability.json') or {}
    for entry in contract.get('exceptions') or []:
        if isinstance(entry, dict) and entry.get('category') == 'engineering-invariant' and entry.get('path'):
            allow.exceptions.add((entry['path'], entry.get('line'), entry.get('sha256')))
    paths = []
    for owned in contract.get('agency_owned') or []:
        if isinstance(owned, dict):
            paths.extend(p for p in owned.get('paths') or [] if isinstance(p, str))
    allow.agency_paths = tuple(paths)
    files = []
    for pattern in ('apps/*/app/locales/*.json', 'app/locales/*.json', 'apps/*/app/lib/strings.ts', 'app/lib/strings.ts'):
        for path in bounded_glob(root, pattern):
            files.append(_rel(root, path))
            text = client_source.read_text(root, _rel(root, path)) or ''
            if path.suffix == '.json':
                flatten_strings(read_json_file(path), allow.microcopy)
            else:
                allow.microcopy.update(m[2].strip().lower() for m in OBJECT_PROP.findall(text))
    for path in bounded_glob(root, 'wordpress/themes/*/languages/*.po'):
        files.append(_rel(root, path))
        text = client_source.read_text(root, _rel(root, path)) or ''
        allow.microcopy.update(m.strip().lower() for m in re.findall(r'^msg(?:id|str)\s+"(.+)"\s*$', text, re.M))
    for path in bounded_glob(root, 'wordpress/themes/*/theme.json'):
        data = read_json_file(path) or {}
        allow.microcopy.update(str(t.get('title')).strip().lower() for t in data.get('customTemplates') or []
                               if isinstance(t, dict) and t.get('title'))
    allow.string_files = tuple(files)
    return allow


def scan_files(root, platform):
    """(relative path, text) of the files the source scan reads: the Hydrogen app dir, or the WordPress theme(s) and
    wordpress/site."""
    if platform == 'shopify':
        app = client_source.hydrogen_app_dir(root)
        files = client_source.source_files(root, app, HYDROGEN_SUFFIXES) if app else []
        return [(rel, text) for rel, text in files if not HYDROGEN_EXCLUDED.search(rel)]
    if platform == 'wordpress':
        files = []
        for base in ['wordpress/themes/' + p.name for p in bounded_glob(root, 'wordpress/themes/*') if p.is_dir()]:
            files.extend(client_source.source_files(root, base, WORDPRESS_SUFFIXES))
        for path in bounded_glob(root, 'wordpress/site/*.php'):  # site-level templates only, not web/ (core, plugins)
            text = client_source.read_text(root, _rel(root, path))
            if text is not None:
                files.append((_rel(root, path), text))
        return [(rel, text) for rel, text in files if not WORDPRESS_EXCLUDED.search(rel)]
    return []


# ---------------------------------------------------------------- classifying one line
def natural_words(text):
    """Word count of a human sentence, or 0 when the string looks like code (class lists, paths, identifiers)."""
    tokens = text.split()
    if not tokens:
        return 0
    natural = sum(1 for t in tokens if WORD.match(t))
    return len(tokens) if natural / len(tokens) >= 0.8 and any(t[0].isalpha() for t in tokens) else 0


def candidate_strings(line, rel):
    """(text, role) pairs a line shows to a visitor: JSX / HTML text nodes, content attributes, object props, a line
    of bare JSX / HTML text, i18n call arguments (role 'i18n')."""
    out = [(m.strip(), 'text') for m in TEXT_NODE.findall(line) if m.strip()]
    for name, _, value in ATTRIBUTE.findall(line):
        if name.lower() in CONTENT_ATTRIBUTES:
            out.append((value.strip(), 'attr:' + name.lower()))
    if rel.endswith(('.tsx', '.jsx')) or (rel.endswith('.ts') and DATA_MODULE_PATH.search(rel)):
        for name, _, value in OBJECT_PROP.findall(line):
            if name.lower() in CONTENT_ATTRIBUTES or name.lower().endswith(('title', 'text', 'copy', 'note', 'label')):
                out.append((value.strip(), 'prop:' + name))
    stripped = line.strip()
    if not out and rel.endswith(('.tsx', '.jsx', '.php', '.html')) and stripped[:1].isalpha() and \
            not re.search(r'[=;(){}<>`$]', stripped):
        out.append((stripped, 'text'))
    i18n = [(m[1].strip(), 'i18n') for m in I18N_CALL.findall(line)]
    i18n_values = {t for t, _ in i18n}
    return [(t, r) for t, r in out if t not in i18n_values] + i18n


def phone_like(match):
    digits = re.sub(r'\D', '', match)
    groups = [g for g in re.split(r'[\s-]+', match.lstrip('+')) if g]
    return 10 <= len(digits) <= 15 and len(groups) <= 5 and all(len(g) >= 2 for g in groups[1:])


def real_email(text):
    """The first email in `text` that is not a placeholder (example.*, .test, .invalid, .localhost), else None."""
    for match in EMAIL.finditer(text):
        if not PLACEHOLDER_EMAIL.search(match.group(0)):
            return match.group(0)
    return None


def typed_kind(text, role, product_titles):
    """The typed classifier a visible string hits, or None."""
    if PRICE.search(text):
        return 'price'
    phone = PHONE.search(text)
    if phone and phone_like(phone.group(0)):
        return 'phone'
    if real_email(text):
        return 'email'
    if STREET.search(text) and POSTCODE.search(text):
        return 'address'
    lowered = text.strip().lower()
    if lowered in product_titles:
        return 'product_name'
    if POLICY.search(text) and natural_words(text) >= 3:
        return 'policy_claim'
    return None


def line_finding(rel, number, line, scan):
    """The most severe hard-coded value on one source line (None when the line holds none)."""
    if not line.strip() or CODE_LINE.match(line) or SKIP_LINE.search(line):
        return None
    found = []
    localhost = LOCALHOST.search(line)
    if localhost:
        found.append(Finding(rel, number, 'localhost_url', localhost.group(0), 'url'))
    image = IMAGE_SRC.search(line)
    if image and scan.repo_raster(image.group(1)):
        found.append(Finding(rel, number, 'image_path', image.group(1), 'src'))
    for text, role in candidate_strings(line, rel):
        if role == 'i18n' and natural_words(text) <= 4:
            continue
        if 'tel:' in line and PHONE.search(line) and role.startswith('attr'):
            found.append(Finding(rel, number, 'phone', text, role))
            continue
        kind = typed_kind(text, role, scan.product_titles)
        if kind:
            found.append(Finding(rel, number, kind, text, role))
            continue
        words = natural_words(text)
        if not words:
            continue
        if words <= 4 or role.split(':')[-1] in MICROCOPY_ATTRIBUTES:
            if text.strip().lower() not in scan.allow.microcopy:
                scan.microcopy.append({'path': rel, 'line': number, 'text': text[:80]})
            continue
        if words >= 8 and LONG_COPY_PATH.search(rel):
            found.append(Finding(rel, number, 'long_copy', text, role))
    if 'mailto:' in line and not any(f.kind == 'email' for f in found):
        email = real_email(line)
        if email:
            found.append(Finding(rel, number, 'email', email, 'mailto'))
    return min(found, key=lambda f: SEVERITY_RANK[f.severity]) if found else None


@dataclass
class SourceScan:
    root: str
    platform: str
    allow: Allowlist
    product_titles: set
    public_dirs: tuple = ()
    microcopy: list = field(default_factory=list)

    def repo_raster(self, src):
        """Is `src` a raster file of the repo (public dir) that is neither an icon nor agency-owned?"""
        if ICON_NAME.search(src):
            return False
        for base in self.public_dirs:
            rel = (base.rstrip('/') + '/' + src.lstrip('/')) if base else src.lstrip('/')
            if (Path(self.root) / rel).is_file():
                return not self.allow.allows(rel, 0, '')
        return False


def public_dirs(root, platform):
    if platform == 'shopify':
        app = client_source.hydrogen_app_dir(root)
        return (str(Path(app).parent / 'public'),) if app else ()
    return tuple(_rel(root, p) for p in bounded_glob(root, 'wordpress/themes/*') if p.is_dir()) + ('wordpress', '')


def scan_source(scan, files, extra_lines=()):
    """Findings of the typed classifiers over `files` (+ provenance (path, line) pairs outside them), source 'seo'."""
    findings = {}
    texts = dict(files)
    for rel, text in files:
        lines = text.splitlines()
        for number, line in enumerate(lines, 1):
            if len(line) > 600 or bound_block_content(lines, number - 1):
                continue
            finding = line_finding(rel, number, line, scan)
            if finding and not scan.allow.allows(rel, number, line):
                findings[(rel, number)] = finding
    for rel, number in extra_lines:
        if (rel, number) in findings or not rel or not number:
            continue
        text = texts.get(rel) if rel in texts else client_source.read_text(scan.root, rel)
        lines = (text or '').splitlines()
        if 1 <= number <= len(lines) and not scan.allow.allows(rel, number, lines[number - 1]) and \
                not bound_block_content(lines, number - 1):
            finding = line_finding(rel, number, lines[number - 1], scan)
            if finding:
                finding.sources = ['seo', 'provenance']
                findings[(rel, number)] = finding
    return findings


def harness_findings(root, scan, scanned_paths):
    """The harness audit's contract findings (context/evidence/editability-report.json, written by
    `.agents/harness/cli.py audit-editability`) inside the scanned files, classified like the scan (source
    'harness'). Colour-only / URL-only reasons are left to the scan's own classifiers."""
    report = read_json_file(Path(root) / 'context/evidence/editability-report.json') or {}
    contract = ((report.get('layers') or {}).get('contract') or {})
    out = {}
    for item in contract.get('findings') or []:
        if not isinstance(item, dict) or item.get('path') not in scanned_paths:
            continue
        reasons = set(item.get('reasons') or [])
        if not reasons & {'literal presentation text', 'client-owned literal', 'content claim in agency-owned layer'}:
            continue
        rel, number = item['path'], item.get('line')
        lines = (client_source.read_text(root, rel) or '').splitlines()
        if not isinstance(number, int) or not 1 <= number <= len(lines) or scan.allow.allows(rel, number, lines[number - 1]):
            continue
        line = lines[number - 1]
        finding = line_finding(rel, number, line, scan)
        if finding is None and 'client-owned literal' in reasons:
            texts = candidate_strings(line, rel)
            finding = Finding(rel, number, 'presentation_text', texts[0][0] if texts else line.strip())
        if finding:
            finding.sources = ['harness']
            out[(rel, number)] = finding
    return out


def merge_findings(*groups):
    merged = {}
    for group in groups:
        for key, finding in group.items():
            if key not in merged:
                merged[key] = finding
                continue
            kept = merged[key]
            if SEVERITY_RANK[finding.severity] < SEVERITY_RANK[kept.severity]:
                finding.sources = sorted(set(kept.sources) | set(finding.sources))
                merged[key] = finding
            else:
                kept.sources = sorted(set(kept.sources) | set(finding.sources))
    return sorted(merged.values(), key=lambda f: (SEVERITY_RANK[f.severity], f.path, f.line))


# ---------------------------------------------------------------- prototype catalog
def prototype_catalog_status(root, ctx):
    """{'active', 'signals', 'records_file', 'image_dir', 'raster_count', 'products', 'env_file'}. Active when a crawled
    response carries x-prototype-catalog, the run env (or <app>/.env) sets PROTOTYPE_CATALOG=1 without
    PRIVATE_STOREFRONT_API_TOKEN, or the catalog rasters and the generated records file both exist."""
    signals = []
    headers = ctx.response_headers() if hasattr(ctx, 'response_headers') else {}
    served = (ctx.get('site_served') or {}).get('home_headers') or {}
    if 'x-prototype-catalog' in headers or 'x-prototype-catalog' in {str(k).lower() for k in served}:
        signals.append('x-prototype-catalog response header')
    status = {'active': False, 'signals': signals, 'raster_count': 0, 'products': []}
    app = client_source.hydrogen_app_dir(root) if root else None
    if app:
        storefront = Path(app).parent.as_posix()
        env = dict(ctx.get('run_env') or {})
        env_file = Path(root) / storefront / '.env'
        if env_file.is_file():
            for raw in (client_source.read_text(root, storefront + '/.env') or '').splitlines():
                key, sep, value = raw.partition('=')
                if sep and not key.strip().startswith('#'):
                    env.setdefault(key.strip(), value.strip().strip('"\''))
        if str(env.get('PROTOTYPE_CATALOG')) == '1' and not env.get('PRIVATE_STOREFRONT_API_TOKEN'):
            signals.append('PROTOTYPE_CATALOG=1 without PRIVATE_STOREFRONT_API_TOKEN')
        image_dir = storefront + '/public/prototype-catalog'
        records = app + '/lib/prototype-catalog/prototype-catalog-records.generated.json'
        rasters = [p for p in glob.iglob(str(Path(root) / image_dir / '*' / '*'))
                   if p.lower().endswith(('.webp', '.png', '.jpg', '.jpeg', '.avif'))]
        if rasters and (Path(root) / records).is_file():
            signals.append(f'{len(rasters)} rasters in {image_dir}/ and {records}')
        status.update({'raster_count': len(rasters), 'image_dir': image_dir, 'records_file': records,
                       'env_example': storefront + '/.env.example'})
        if (Path(root) / records).is_file():
            status['products'] = catalog_products(root, records, image_dir)
    status['active'] = bool(signals)
    return status


def catalog_products(root, records, image_dir):
    """Products to import: {handle, title, sku, descriptionHtml, productType, tags, images: [public paths]}."""
    data = read_json_file(Path(root) / records) or {}
    out = []
    for product in data.get('products') or []:
        if not isinstance(product, dict) or not product.get('handle'):
            continue
        sku = product.get('sku') or ''
        folder = Path(root) / image_dir / sku
        images = sorted(p.name for p in folder.glob('*-1400.webp')) if sku and folder.is_dir() else []
        out.append({'handle': product['handle'], 'title': product.get('title') or product['handle'], 'sku': sku,
                    'descriptionHtml': product.get('description') or '', 'productType': product.get('chairType') or '',
                    'tags': list(product.get('tags') or []) + list(product.get('categories') or []),
                    'images': ['/prototype-catalog/' + sku + '/' + name for name in images]})
    return out


def prototype_changes(ctx, status):
    """The critical site finding: an admin migration importing every product, then PROTOTYPE_CATALOG off."""
    severity = 'major' if ctx.get('allow_prototype') else 'critical'
    products = status['products']
    admin = {'platform': 'shopify', 'resource': 'product', 'handle': 'prototype-catalog', 'field': 'catalog_import',
             'value': {'products': products, 'count': len(products)},
             'where_in_admin': 'Shopify Admin > Products (import), then Content > Files for the images',
             'script': SHOPIFY_SCRIPT}
    migration = make_change(None, HARDCODED_CHECK_NAME, 'prototype_catalog.import', status.get('records_file'),
                            f'Import {len(products)} products and their images into Shopify', op='set_json',
                            target=admin_target('prototype-catalog'), requirement=REQUIREMENT, severity=severity,
                            applier='admin_migration', admin=admin, impact='high', confidence=0.95,
                            change_id_='chg_' + digest('prototype-catalog|import'),
                            rationale='The storefront renders an in-repo prototype catalog (' + '; '.join(status['signals'])
                            + '); the products must live in the Shopify admin', facts=status['signals'])
    changes = [migration]
    example = status.get('env_example')
    text = client_source.read_text(ctx['repo_root'], example) if example else None
    match = re.search(r'^[ \t]*#?[ \t]*PROTOTYPE_CATALOG=1[ \t]*$', text or '', re.M)
    if match:
        line_number = text[:match.start()].count('\n') + 1
        old = match.group(0).strip()
        code = change_record_v2.snippet_for(ctx['repo_root'], {'file': example, 'line': line_number}, old,
                                            'PROTOTYPE_CATALOG=0', 'set_text')
        if code and not code.get('mismatch'):
            changes.append(make_change(None, HARDCODED_CHECK_NAME, 'prototype_catalog.flag', old, 'PROTOTYPE_CATALOG=0',
                                       op='set_text', target=file_target(example, line_number), requirement=REQUIREMENT,
                                       severity=severity, applier='code', impact='high', confidence=0.9,
                                       code={k: v for k, v in code.items() if k != 'span'},
                                       depends_on=[migration['id']], extra={'v2_op': 'replace_snippet'},
                                       change_id_='chg_' + digest('prototype-catalog|flag'),
                                       rationale='Deploy with the prototype catalog off once the products are imported; '
                                       'a set PRIVATE_STOREFRONT_API_TOKEN also disables it'))
    for change in changes:
        change['scope'] = 'site'
    return changes


# ---------------------------------------------------------------- fixes
def digest(seed):
    return hashlib.sha1(seed.encode('utf-8')).hexdigest()[:10]


def file_target(rel, line):
    target = {'file': rel, 'line': line, 'kind': 'literal', 'scope': 'site', 'verified': True}
    target['key'] = change_operations.target_key(target)
    return target


def admin_target(key):
    return {'kind': 'cms', 'scope': 'data', 'verified': True, 'key': 'admin:' + key}


def snake(text, limit=4):
    words = re.findall(r'[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+', text)
    return '_'.join(w.lower() for w in words[:limit]) or 'content'


def key_for(finding, used, existing=()):
    """A settings / option key: an existing key of the same kind (phone, email) when there is one, else
    <file stem>_<kind suffix>, unique within the run."""
    suffix = KIND_KEY_SUFFIX.get(finding.kind, 'text')
    for key in existing:
        if suffix in ('phone', 'email') and suffix in key:
            return key, True
    stem = re.sub(r'(?:Action|Section|Component|Block|Pattern|Route)$', '', Path(finding.path).stem)
    stem = re.sub(r'\.(?:php|html)$', '', stem).replace('-', ' ').replace('_', ' ')
    base = snake(stem.title().replace(' ', '') if ' ' in stem else stem, 3) + '_' + suffix
    key, n = base, 2
    while key in used:
        key, n = f'{base}_{n}', n + 1
    used.add(key)
    return key, False


@dataclass
class HydrogenBinding:
    """The settings metaobject plumbing of a Hydrogen client (spec C3 fix pattern)."""
    type: str = 'agency_storefront_settings'
    handle: str = 'published'
    defaults_file: str | None = None
    defaults_keys: tuple = ()
    last_key_line: int | None = None

    @classmethod
    def read(cls, root):
        binding = cls()
        app = client_source.hydrogen_app_dir(root)
        settings = client_source.read_text(root, app + '/lib/settings.ts') if app else None
        found = re.search(r'type:\s*\\?"(\w+)\\?"\s*,\s*handle:\s*\\?"(\w+)\\?"', settings or '')
        if found:
            binding.type, binding.handle = found.group(1), found.group(2)
        for path in bounded_glob(root, 'packages/*/src/settings.ts'):
            rel = _rel(root, path)
            text = client_source.read_text(root, rel) or ''
            block = re.search(r'export const SETTINGS_DEFAULTS\s*=\s*\{\n(.*?)\n\};', text, re.S)
            if not block:
                continue
            start = text[:block.start(1)].count('\n') + 1
            lines = block.group(1).split('\n')
            keys = [m.group(1) for m in (re.match(r'\s*(\w+)\s*:', l) for l in lines) if m]
            last = max((i for i, l in enumerate(lines) if re.match(r'\s*\w+\s*:.*,\s*$', l)), default=None)
            binding.defaults_file, binding.defaults_keys = rel, tuple(keys)
            binding.last_key_line = start + last if last is not None else None
            break
        return binding


def root_data_name(text):
    found = re.search(r'const\s+(\w+)\s*=\s*useRouteLoaderData<typeof\s+\w+>\(\s*["\']root["\']\s*\)', text or '')
    return found.group(1) if found else None


def hydrogen_new_line(line, finding, key, var):
    """The template line with the literal replaced by the settings read (None when it cannot be rewritten)."""
    ref = f'{var or "rootData"}?.settings.{key}'
    stripped = line.strip()
    indent = line[:len(line) - len(line.lstrip())]
    whole = re.match(r'^<(\w+)([^>]*)>' + re.escape(finding.text) + r'</\1>$', stripped)
    if whole and finding.role == 'text':
        name, attrs = whole.group(1), whole.group(2)
        plain = f'{var or "rootData"}.settings.{key}'
        return f'{indent}{{{ref} ? (<{name}{attrs}>{{{plain}}}</{name}>) : null}}'
    if finding.role == 'src' or finding.role.startswith('attr:'):
        replaced = re.sub(r'(["\'])' + re.escape(finding.text) + r'\1', '{' + ref + ' ?? ""}', line, count=1)
        return replaced if replaced != line else None
    if finding.role.startswith('prop:'):
        replaced = re.sub(r'(["\'`])' + re.escape(finding.text) + r'\1', ref + ' ?? ""', line, count=1)
        return replaced if replaced != line else None
    if finding.text in line:
        return line.replace(finding.text, '{' + ref + '}', 1)
    return None


BLOCK_OPENER = re.compile(r'^(\s*<!--\s*wp:(?:heading|paragraph|button)\b)\s*(\{.*\})?\s*(/?-->)\s*$')


def bound_block_content(lines, index):
    """True when line `index` is the fallback text of a core block whose opener (within 3 lines above) binds its content
    (`metadata.bindings.content`): the block renders the bound value, the literal is only the editor fallback."""
    for back in range(index - 1, max(-1, index - 4), -1):
        opener = BLOCK_OPENER.match(lines[back])
        if opener:
            try:
                attrs = json.loads(opener.group(2)) if opener.group(2) else {}
            except ValueError:
                return False
            bindings = (attrs.get('metadata') or {}).get('bindings') if isinstance(attrs, dict) else None
            return isinstance(bindings, dict) and 'content' in bindings
        if lines[back].strip().startswith('<!-- /wp:'):
            return False
    return False


def wordpress_new_lines(lines, index, finding, key):
    """(line index, new line) binding a WordPress literal: a core heading / paragraph / button block opener within 3
    lines above gets `metadata.bindings.content`; a PHP template echoes the option; else None."""
    for back in range(index - 1, max(-1, index - 4), -1):
        opener = BLOCK_OPENER.match(lines[back])
        if opener:
            attrs = json.loads(opener.group(2)) if opener.group(2) else {}
            metadata = attrs.setdefault('metadata', {})
            metadata.setdefault('bindings', {})['content'] = {'source': 'agency/site-content', 'args': {'key': key}}
            return back, f'{opener.group(1)} {json.dumps(attrs, ensure_ascii=False, separators=(",", ":"))} {opener.group(3)}'
        if lines[back].strip().startswith('<!-- /wp:'):
            break
    if finding.path.endswith('.php') and finding.text in lines[index]:
        echo = f"<?php echo esc_html( get_option( 'agency_{key}', '' ) ); ?>"
        if finding.role == 'src':
            echo = f"<?php echo esc_url( get_option( 'agency_{key}', '' ) ); ?>"
        return index, lines[index].replace(finding.text, echo, 1)
    return None


def localhost_new_line(line, finding):
    url = finding.text
    path = re.sub(r'^https?://[^/]+', '', url) or '/'
    if finding.path.endswith('.php'):
        quoted = re.search(r'(["\'])' + re.escape(url) + r'\1', line)
        uploads = re.search(r'/(?:app|wp-content)/(uploads/.*)$', path)
        call = f"content_url( '{uploads.group(1)}' )" if uploads else f"home_url( '{path}' )"
        return line.replace(quoted.group(0), call, 1) if quoted else None
    return line.replace(url, path, 1)


def code_from_lines(root, rel, number, old_line, new_line):
    """The code{} block replacing one line, cut from the file by snippet_for (None when it cannot be located)."""
    code = change_record_v2.snippet_for(root, {'file': rel, 'line': number}, old_line.strip(), new_line.strip(), 'set_text')
    if not code or code.get('mismatch'):
        return None
    return {k: v for k, v in code.items() if k != 'span'}


def site_content_module(keys):
    listed = ', '.join(f"'{k}'" for k in keys)
    return f"""<?php
/**
 * Site content: merchant-owned copy kept in options (Settings > Site content) and bound to blocks through the
 * `agency/site-content` Block Bindings source (WordPress 6.5+). Proposed by the SEO agent's hard-coded content check.
 */

defined('ABSPATH') || exit;

const AGENCY_SITE_CONTENT_KEYS = [{listed}];

add_action('init', function (): void {{
    foreach (AGENCY_SITE_CONTENT_KEYS as $key) {{
        register_setting('agency_site_content', 'agency_' . $key, [
            'type' => 'string', 'default' => '', 'show_in_rest' => true, 'sanitize_callback' => 'wp_kses_post',
        ]);
    }}
    if (function_exists('register_block_bindings_source')) {{
        register_block_bindings_source('agency/site-content', [
            'label' => __('Site content', 'agency'),
            'get_value_callback' => fn(array $args) => (string) get_option('agency_' . sanitize_key($args['key'] ?? ''), ''),
        ]);
    }}
}});

add_action('admin_menu', function (): void {{
    add_options_page(__('Site content', 'agency'), __('Site content', 'agency'), 'manage_options', 'agency-site-content', function (): void {{
        echo '<div class="wrap"><h1>' . esc_html__('Site content', 'agency') . '</h1><form method="post" action="options.php">';
        settings_fields('agency_site_content');
        echo '<table class="form-table">';
        foreach (AGENCY_SITE_CONTENT_KEYS as $key) {{
            $name = 'agency_' . $key;
            printf('<tr><th scope="row"><label for="%1$s">%2$s</label></th><td><textarea class="large-text" rows="2" id="%1$s" name="%1$s">%3$s</textarea></td></tr>',
                esc_attr($name), esc_html(ucfirst(str_replace('_', ' ', $key))), esc_textarea((string) get_option($name, '')));
        }}
        echo '</table>';
        submit_button();
        echo '</form></div>';
    }});
}});
"""


class FixBuilder:
    """Turns findings into (code change, admin_migration change) pairs for one client."""

    def __init__(self, ctx, root, platform):
        self.ctx, self.root, self.platform = ctx, root, platform
        self.used_keys = set()
        self.new_keys = []
        self.hydrogen = HydrogenBinding.read(root) if platform == 'shopify' else None
        self.texts = {}

    def lines(self, rel):
        if rel not in self.texts:
            self.texts[rel] = (client_source.read_text(self.root, rel) or '').split('\n')
        return self.texts[rel]

    def changes_for(self, finding):
        lines = self.lines(finding.path)
        if not 1 <= finding.line <= len(lines):
            return []
        line = lines[finding.line - 1]
        if finding.kind == 'localhost_url':
            new_line = localhost_new_line(line, finding)
            code = code_from_lines(self.root, finding.path, finding.line, line, new_line) if new_line else None
            if not code:
                return []
            return [self.code_change(finding, code, 'url', finding.text, re.sub(r'^https?://[^/]+', '', finding.text),
                                     rationale='A localhost URL is served to visitors and crawlers; use a root-relative '
                                     'or WordPress content URL (or noindex / drop the preview from the deploy)')]
        if self.platform == 'shopify':
            return self.shopify_pair(finding, line)
        return self.wordpress_pair(finding, lines)

    def shopify_pair(self, finding, line):
        binding = self.hydrogen
        key, existing = key_for(finding, self.used_keys, binding.defaults_keys)
        var = root_data_name('\n'.join(self.lines(finding.path)))
        new_line = hydrogen_new_line(line, finding, key, var)
        code = code_from_lines(self.root, finding.path, finding.line, line, new_line) if new_line else None
        if not code:
            return []
        if not existing:
            self.new_keys.append(key)
        status = 'proposed' if var and binding.defaults_file else 'needs_input'
        native = finding.kind == 'product_name'
        code_change = self.code_change(
            finding, code, key, finding.text, '{' + (var or 'rootData') + '?.settings.' + key + '}', status=status,
            rationale=f'{KIND_LABEL[finding.kind].capitalize()} hard-coded in the template; read it from the '
            f'{binding.type} metaobject (settings.{key}) so the merchant edits it in the admin'
            + ('' if var else '; bring `const rootData = useRouteLoaderData<typeof rootLoader>("root")` into the component')
            + ('; for a product, prefer the Storefront query field product.title' if native else ''))
        admin = {'platform': 'shopify', 'resource': 'metaobject', 'type': binding.type, 'handle': binding.handle,
                 'field': key, 'value': finding.text, 'script': SHOPIFY_SCRIPT,
                 'where_in_admin': 'Agency Admin > Settings > ' + key.replace('_', ' ')}
        return [code_change, self.admin_change(finding, admin, code_change)]

    def wordpress_pair(self, finding, lines):
        key, _ = key_for(finding, self.used_keys)
        bound = wordpress_new_lines(lines, finding.line - 1, finding, key)
        if not bound:
            return []
        index, new_line = bound
        code = code_from_lines(self.root, finding.path, index + 1, lines[index], new_line)
        if not code:
            return []
        self.new_keys.append(key)
        code_change = self.code_change(
            finding, code, key, finding.text, f'agency/site-content:{key}',
            rationale=f'{KIND_LABEL[finding.kind].capitalize()} hard-coded in the theme; bind it to the option '
            f'agency_{key} (Settings > Site content) so the owner edits it without a deploy')
        command = f'wp option update agency_{key} {shlex.quote(finding.text)}'
        admin = {'platform': 'wordpress', 'resource': 'option', 'handle': 'agency_site_content',
                 'field': 'agency_' + key, 'value': finding.text, 'command': command, 'script': WORDPRESS_SCRIPT,
                 'where_in_admin': 'WordPress Admin > Settings > Site content > ' + key.replace('_', ' ')}
        return [code_change, self.admin_change(finding, admin, code_change)]

    def code_change(self, finding, code, field_key, current, value, *, rationale, status='proposed'):
        target = file_target(finding.path, code.get('line') or finding.line)
        change = make_change(None, HARDCODED_CHECK_NAME, 'hardcoded.' + finding.kind + '.' + field_key, current, value,
                             op='set_text', target=target, rationale=rationale, requirement=REQUIREMENT,
                             severity=finding.severity, applier='code', code=code, status=status, confidence=0.8,
                             impact='high' if finding.severity in ('critical', 'major') else 'medium',
                             extra={'v2_op': 'replace_snippet', 'scope': 'site',
                                    'evidence': {'finding': finding.summary()}},
                             change_id_='chg_' + digest(f'{finding.path}|{finding.line}|code'),
                             facts=[f'{finding.path}:{finding.line}'])
        change['evidence'].update({'finding': finding.summary()})
        return change

    def admin_change(self, finding, admin, code_change):
        change = make_change(None, HARDCODED_CHECK_NAME, 'hardcoded.' + finding.kind + '.' + admin['field'] + '.value',
                             None, finding.text, op='set_text', target=admin_target(admin['field']),
                             requirement=REQUIREMENT, severity=finding.severity, applier='admin_migration', admin=admin,
                             depends_on=[code_change['id']], confidence=0.8,
                             rationale='Enter the value the template used to hard-code: ' + admin['where_in_admin'],
                             change_id_='chg_' + digest(f'{finding.path}|{finding.line}|admin'),
                             facts=[f'{finding.path}:{finding.line}'], extra={'scope': 'site'})
        change['evidence'].update({'finding': finding.summary()})
        return change

    def shared_changes(self, dependents):
        """The one change every binding needs first: the new SETTINGS_DEFAULTS keys (Hydrogen) or the site-content
        module (WordPress). `dependents` (the template code changes) get it in their depends_on."""
        if not self.new_keys:
            return []
        change = None
        if self.platform == 'shopify' and self.hydrogen.defaults_file and self.hydrogen.last_key_line:
            rel, number = self.hydrogen.defaults_file, self.hydrogen.last_key_line
            line = self.lines(rel)[number - 1]
            indent = line[:len(line) - len(line.lstrip())]
            new = line + ''.join(f'\n{indent}{k}: "",' for k in self.new_keys)
            code = change_record_v2.snippet_for(self.root, {'file': rel, 'line': number}, line.strip(), new.strip(), 'set_text')
            if code and not code.get('mismatch'):
                change = make_change(None, HARDCODED_CHECK_NAME, 'hardcoded.settings_defaults', None, list(self.new_keys),
                                     op='set_text', target=file_target(rel, number), requirement=REQUIREMENT,
                                     severity='major', applier='code', code={k: v for k, v in code.items() if k != 'span'},
                                     extra={'v2_op': 'insert_snippet', 'scope': 'site'}, impact='high',
                                     change_id_='chg_' + digest('settings-defaults|' + ','.join(self.new_keys)),
                                     rationale='One SETTINGS_DEFAULTS key per value gives a metaobject field definition, '
                                     'an Agency Admin control and a storefront reader')
        elif self.platform == 'wordpress':
            rel = 'modules/site-content/site-content.php'
            if not (Path(self.root) / rel).exists():
                body = site_content_module(self.new_keys)
                change = make_change(None, HARDCODED_CHECK_NAME, 'hardcoded.site_content_module', None, body,
                                     op='create_file', target=file_target(rel, 1), requirement=REQUIREMENT,
                                     severity='major', applier='code', extra={'v2_op': 'create_file', 'scope': 'site'},
                                     code={'file': rel, 'file_sha256': '', 'old_snippet': '', 'new_snippet': body},
                                     impact='high', change_id_='chg_' + digest('site-content-module'),
                                     rationale='Registers the agency_site_content options and the agency/site-content '
                                     'Block Bindings source; add "site-content" to agency.config.json modules and run '
                                     '`bun bin/agency.mjs sync`')
        if change is None:
            return []
        for dependent in dependents:
            dependent['depends_on'] = [change['id']] + list(dependent.get('depends_on') or [])
        return [change]


# ---------------------------------------------------------------- the check
def provenance_literals(ctx):
    """This page's served values whose exploration edit kind is literal / prop: [{path, line, kind, text, field}]."""
    rows = []
    for heading in ctx.get('heading_records') or []:
        edit = heading.get('edit') or {}
        if isinstance(edit, dict) and edit.get('kind') in PROVENANCE_EDIT_KINDS and edit.get('file'):
            rows.append({'path': edit['file'], 'line': edit.get('line'), 'kind': edit['kind'],
                         'text': (heading.get('text') or '')[:160], 'field': 'h' + str(heading.get('level') or '')})
    for section in ctx.get('sections') or []:
        for block in section.get('blocks') or []:
            edit = block.get('edit') or {}
            if isinstance(edit, dict) and edit.get('kind') in PROVENANCE_EDIT_KINDS and edit.get('file'):
                rows.append({'path': edit['file'], 'line': edit.get('line'), 'kind': edit['kind'],
                             'text': (block.get('text') or '')[:160], 'field': block.get('tag') or 'block'})
    return rows


def product_titles(ctx):
    """Crawled product titles (product page URLs of the site model), lowercased."""
    pages = ctx.get('site_pages') if isinstance(ctx.get('site_pages'), dict) else {}
    titles = set()
    for url, page in pages.items():
        if isinstance(url, str) and '/products/' in url and isinstance(page, dict):
            title = page.get('h1') or page.get('title')
            if isinstance(title, str) and len(title.split()) >= 2:
                titles.add(re.split(r'\s+[|–—-]\s+', title)[0].strip().lower())
    return titles


def check_hardcoded(ctx, prior=None):
    ctx = PageContext.of(ctx, prior)
    root = ctx.get('repo_root')
    provenance = provenance_literals(ctx)
    if not root or not Path(root).is_dir():
        return check_result(status='skipped', data={'reason': 'no client checkout (repo_root)', 'provenance_literals': provenance})
    platform = platform_of(ctx, root)
    if platform not in ('shopify', 'wordpress'):
        return check_result(status='skipped', data={'reason': 'not a Shopify or WordPress client', 'provenance_literals': provenance})
    data = {'platform': platform, 'provenance_literals': provenance[:50]}
    if not ctx.reports_site_wide_items():
        data['reported_on'] = 'the site_items_owner page'
        return check_result(data=data)
    allow = read_allowlist(root)
    scan = SourceScan(root, platform, allow, product_titles(ctx), public_dirs(root, platform))
    files = scan_files(root, platform)
    extra = [(r['path'], r['line']) for r in provenance if isinstance(r.get('line'), int)]
    findings = merge_findings(scan_source(scan, files, extra), harness_findings(root, scan, {rel for rel, _ in files}))
    site_changes, templates, advice = [], [], []
    builder = FixBuilder(ctx, root, platform)
    fixed = 0
    for finding in findings:
        if fixed >= MAX_FIXED_FINDINGS:
            break
        pair = builder.changes_for(finding)
        if pair:
            fixed += 1
            site_changes.extend(pair)
            templates.extend(c for c in pair if c.get('applier') == 'code' and finding.kind != 'localhost_url')
    site_changes = builder.shared_changes(templates) + site_changes
    prototype = prototype_catalog_status(root, ctx) if platform == 'shopify' else {'active': False, 'signals': []}
    if prototype['active']:
        site_changes = prototype_changes(ctx, prototype) + site_changes
    if scan.microcopy:
        advice.append(change_operations.advice(ctx, HARDCODED_CHECK_NAME, 'hardcoded.microcopy',
                                               f'{len(scan.microcopy)} inline UI strings (<= 4 words): move them to the '
                                               'locale / theme string file', impact='low',
                                               evidence={'severity': 'info', 'sample': scan.microcopy[:20]}))
    counts = {}
    for finding in findings:
        counts[finding.severity] = counts.get(finding.severity, 0) + 1
    if prototype['active']:   # the active prototype catalog is one site finding (critical unless allowed)
        level = 'major' if ctx.get('allow_prototype') else 'critical'
        counts[level] = counts.get(level, 0) + 1
    data.update({
        'findings': [f.summary() for f in findings[:MAX_LISTED_FINDINGS]], 'counts': counts,
        'fixed_findings': fixed, 'unfixed_findings': len(findings) - fixed,
        'prototype_catalog': {k: v for k, v in prototype.items() if k != 'products'} |
                             ({'product_count': len(prototype.get('products') or [])} if prototype.get('active') else {}),
        'outcome': PROTOTYPE_BLOCKED if prototype['active'] and not ctx.get('allow_prototype') else
                   ('findings' if findings else 'clean'),
        'scanned_files': len(files), 'harness_report': (Path(root) / 'context/evidence/editability-report.json').is_file(),
    })
    return check_result(data=data, advice=advice, site_changes=site_changes)


class HardcodedContentCheck(BaseSeoCheck):
    """Hard-coded merchant data and an active prototype catalog (spec C3)."""

    name = HARDCODED_CHECK_NAME
    skill = 'hardcoded-content'
    seo_category = 'technical'
    requirement = REQUIREMENT

    def run(self, ctx, prior, writer):
        return check_hardcoded(ctx, prior)
