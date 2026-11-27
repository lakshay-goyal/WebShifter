"""Validate ecom-research outputs: company, competitors, category conventions, brand sprint.

Does not fetch or browse. It checks that the research the agent recorded exists, is
dated and sourced, meets the competitor counts, includes every competitor the client
named in intake, is backed by crawler captures (or a named human waiver), and that a
missing/"needs help" brand input produced a brand sprint instead of a neutral default.
Reviewers still judge whether the findings are true and useful.
"""
import datetime as dt
import importlib.util
import re
from pathlib import Path
from urllib.parse import urlsplit

RESEARCH = 'context/research'
COMPANY = RESEARCH + '/company.md'
COMPETITORS = RESEARCH + '/competitors.json'
CONVENTIONS = RESEARCH + '/category-conventions.md'
BRAND_SPRINT = RESEARCH + '/brand-sprint.md'
MIN_DIRECT = 5
MIN_ASPIRATIONAL = 3
MIN_COMPANY_SOURCES = 3
MIN_NAMED_PER_CONVENTION = 2

URL_RE = re.compile(r'https?://[^\s<>()\[\]"\'`|]+')
DATE_RE = re.compile(r'\b(\d{4}-\d{2}-\d{2})\b')
HEX_RE = re.compile(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b')
HEADING_RE = re.compile(r'^(#{1,6})\s+(.*)$', re.M)
ANSWER_RE = re.compile(r'^\s*\*\*answer:?\*\*:?', re.I | re.M)
COMPETITOR_HINT = re.compile(r'competitor|compare you with|compared with|who else (?:do )?customers|rivals?\b', re.I)
COMPANY_HINT = re.compile(r'social (?:handles?|media|profiles?|accounts?)|marketplace (?:pages?|listings?|stores?)|review profiles?|links? to your (?:store|website|shop|business)', re.I)
BRAND_GAP_RE = re.compile(r'brand[^\n:]{0,40}:\s*\**\s*(needs? help|needs? updating|not sure|nothing yet|missing|none)\b', re.I)
NEUTRAL_RE = re.compile(r'\b(?:stay|stays|remain|remains|keep(?:ing)?|default(?:s|ed)?\s+to)\s+(?:it\s+|the\s+brand\s+)?neutral\b', re.I)
STATUS_RE = re.compile(r'^\W*status\W*:\W*(proposed|approved)\b', re.I | re.M)
TRAILING = '.,;:!?*_>'

COMPANY_SECTIONS = {
    'website': r'site|website|store|shop',
    'socials': r'social|instagram|facebook|youtube|linkedin',
    'marketplaces': r'marketplace|amazon|flipkart|etsy|listing',
    'reviews and press': r'review|press|news|media|rating',
}
CONVENTION_SECTIONS = {
    'home': r'\bhome',
    'collection': r'collection|listing|category|\bplp\b',
    'product': r'product|\bpdp\b',
    'cart': r'cart|basket|\bbag\b',
}
SPRINT_SECTIONS = {
    'display face': r'display|typeface|type|font',
    'palette': r'palette|colou?r',
    'motif': r'motif|pattern|graphic|device|ornament',
    'imagery': r'imagery|photo|image|art direction',
}


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _today():
    return dt.datetime.now(dt.timezone.utc).date()


def _check_date(value, label):
    try:
        parsed = dt.date.fromisoformat(value[:10])
    except ValueError as exc:
        raise ValueError(label + ' date invalid: ' + value) from exc
    if parsed > _today() + dt.timedelta(days=1):
        raise ValueError(label + ' date cannot be in the future: ' + value)


def _clean(url):
    return url.rstrip(TRAILING)


def host(url):
    return (urlsplit(url).hostname or '').lower().removeprefix('www.')


def url_key(url):
    parts = urlsplit(url)
    return host(url) + parts.path.rstrip('/').lower()


def _placeholder(url):
    """Intake-form examples (example.com, yourbrand handles) are not client answers."""
    name = host(url)
    return (not name or name in {'example.com', 'example.net', 'example.org'}
            or any(token in url.lower() for token in ('yourbrand', 'yourstore', 'yourcompany', 'yourshop')))


def sections(text):
    """Split markdown into (heading, body) pairs; text before the first heading has heading ''."""
    marks = list(HEADING_RE.finditer(text))
    result = [('', text[:marks[0].start()] if marks else text)]
    for index, mark in enumerate(marks):
        end = marks[index + 1].start() if index + 1 < len(marks) else len(text)
        result.append((mark.group(2).strip(), text[mark.end():end]))
    return result


def _answer(body):
    found = ANSWER_RE.search(body)
    return body[found.end():] if found else body


def _regular(root, relative, label):
    path = root / relative
    if path.is_symlink() or not path.is_file() or path.resolve() != path or not path.stat().st_size:
        raise ValueError(label + ' missing or not a regular non-empty file: ' + relative + '; run ecom-research')
    return path


def intake_texts(root):
    folder = root / 'context/intake'
    if not folder.is_dir():
        return []
    paths = sorted(p for p in folder.rglob('*') if p.is_file() and not p.is_symlink() and p.suffix.lower() in {'.md', '.markdown', '.txt'})
    return [p.read_text(errors='replace') for p in paths]


def _profile_links(root, read_json, key):
    path = root / 'context/client-profile.json'
    if not path.is_file():
        return [], []
    data = read_json(path)
    items = data.get(key, []) if isinstance(data, dict) else []
    urls, names = [], []
    for item in items if isinstance(items, list) else []:
        if isinstance(item, str):
            (urls if URL_RE.match(item) else names).append(item)
        elif isinstance(item, dict):
            if isinstance(item.get('url'), str) and URL_RE.match(item['url']):
                urls.append(item['url'])
            elif isinstance(item.get('name'), str) and item['name'].strip():
                names.append(item['name'].strip())
    return urls, names


def intake_links(root, read_json):
    """Competitor and company links the client named in intake (answers only, no placeholders)."""
    competitors, company = [], []
    for text in intake_texts(root):
        for heading, body in sections(text):
            context = heading + '\n' + body
            urls = [_clean(u) for u in URL_RE.findall(_answer(body))]
            urls = [u for u in urls if not _placeholder(u)]
            if COMPETITOR_HINT.search(context):
                competitors.extend(urls)
            elif COMPANY_HINT.search(context):
                company.extend(urls)
    profile_competitors, competitor_names = _profile_links(root, read_json, 'competitors')
    profile_company, _ = _profile_links(root, read_json, 'company_links')
    dedupe = lambda values, key: list({key(v): v for v in values}.values())
    return {
        'competitor_urls': dedupe(competitors + profile_competitors, host),
        'competitor_names': dedupe(competitor_names, str.casefold),
        'company_urls': dedupe(company + profile_company, url_key),
    }


def brand_sprint_reasons(root):
    """Why a brand sprint is required: intake marks brand inputs missing/needs help, or none were supplied."""
    reasons = []
    for text in intake_texts(root):
        reasons.extend(match.group(0).strip() for match in BRAND_GAP_RE.finditer(text))
    brand = root / 'context/assets/brand'
    supplied = [p for p in brand.rglob('*') if p.is_file() and p.name not in {'.gitkeep', 'README.md'}] if brand.is_dir() else []
    if not supplied:
        reasons.append('no brand assets supplied in context/assets/brand')
    return reasons


def _require_sections(text, wanted, label):
    headings = [heading for heading, _ in sections(text) if heading]
    found = {}
    for name, pattern in wanted.items():
        matches = [h for h in headings if re.search(pattern, h, re.I)]
        if not matches:
            raise ValueError(label + ' missing section: ' + name)
        found[name] = '\n'.join(body for heading, body in sections(text) if heading in matches)
    return found


def _mentions(text, names):
    lowered = text.casefold()
    return {name for name in names if name.casefold() in lowered}


def validate(root, read_json, schema_errors, digest):
    root = Path(root).resolve()
    reference = _load('harness_reference_research_for_research', 'reference_research.py')
    crawl = _load('harness_crawl_manifest_for_research', 'crawl_manifest.py')
    named = intake_links(root, read_json)

    # Company: site, socials, marketplaces, reviews/press, each with dated sources.
    company = _regular(root, COMPANY, 'company research').read_text()
    _require_sections(company, COMPANY_SECTIONS, 'company research')
    dated = [line for line in company.splitlines() if URL_RE.search(line) and DATE_RE.search(line)]
    if len(dated) < MIN_COMPANY_SOURCES:
        raise ValueError(f'company research needs at least {MIN_COMPANY_SOURCES} source URLs with access dates (YYYY-MM-DD) on the same line')
    for line in dated:
        for value in DATE_RE.findall(line):
            _check_date(value, 'company research access')
    cited = {url_key(_clean(u)) for u in URL_RE.findall(company)}
    for url in named['company_urls']:
        if url_key(url) not in cited:
            raise ValueError('company research must cover every company link from intake: ' + url)

    # Competitors: schema, counts, intake names, crawler-backed page types.
    path = _regular(root, COMPETITORS, 'competitor research')
    data = read_json(path)
    errors = schema_errors(data, 'competitors')
    if errors:
        raise ValueError('; '.join(errors))
    _check_date(data['researched_at'], 'competitor research')
    entries = data['competitors']
    ids = [c['id'] for c in entries]
    hosts = [host(reference.public_url(c['url'])) for c in entries]
    if len(set(ids)) != len(ids) or len(set(hosts)) != len(hosts):
        raise ValueError('competitor research has duplicate IDs or sites')
    tiers = {tier: sum(c['tier'] == tier for c in entries) for tier in ('direct', 'aspirational')}
    if tiers['direct'] < MIN_DIRECT or tiers['aspirational'] < MIN_ASPIRATIONAL:
        raise ValueError(f"competitor research needs at least {MIN_DIRECT} direct and {MIN_ASPIRATIONAL} aspirational competitors; found {tiers['direct']} direct, {tiers['aspirational']} aspirational")
    by_host = {host(c['url']): c for c in entries}
    by_name = {c['name'].casefold(): c for c in entries}
    for url in named['competitor_urls']:
        match = by_host.get(host(url))
        if not match or match['tier'] != 'direct' or match['source'] != 'intake':
            raise ValueError('competitor named in intake must be a direct competitor with source "intake": ' + host(url))
    for name in named['competitor_names']:
        match = by_name.get(name.casefold())
        if not match or match['tier'] != 'direct' or match['source'] != 'intake':
            raise ValueError('competitor named in intake must be a direct competitor with source "intake": ' + name)
    waivers = crawl.load_waivers(root, read_json, schema_errors)
    sites = crawl.load_manifest(root, read_json, schema_errors) or {}
    for competitor in entries:
        for item in competitor['evidence']:
            reference.public_url(item['url'])
            _check_date(item['accessed_at'], 'competitor evidence access')
        site = sites.get(competitor['id'])
        if site is None:
            raise ValueError('competitor has no crawler output; run `bun run crawl:references -- --source competitors`: ' + competitor['id'])
        captured = crawl.check_site(root, site, waivers, digest, url=competitor['url']) - {'other'}
        if set(competitor['page_types_captured']) - {'other'} != captured:
            raise ValueError('competitor page_types_captured must match its crawler captures (' + ', '.join(sorted(captured)) + '): ' + competitor['id'])

    # Category conventions per page type, grounded in named competitors.
    names = {c['name'] for c in entries}
    conventions = _require_sections(_regular(root, CONVENTIONS, 'category conventions').read_text(), CONVENTION_SECTIONS, 'category conventions')
    for page_type, body in conventions.items():
        if len(_mentions(body, names)) < MIN_NAMED_PER_CONVENTION:
            raise ValueError(f'category conventions for {page_type} must cite at least {MIN_NAMED_PER_CONVENTION} researched competitors by name')

    # Brand sprint: missing or "needs help" brand input is a design task, not a neutral default.
    reasons = brand_sprint_reasons(root)
    if reasons:
        sprint = (root / BRAND_SPRINT)
        if not sprint.exists():
            raise ValueError('brand inputs are missing or need help (' + '; '.join(reasons[:3]) + '); write ' + BRAND_SPRINT + ' instead of defaulting to neutral')
        text = _regular(root, BRAND_SPRINT, 'brand sprint').read_text()
        found = _require_sections(text, SPRINT_SECTIONS, 'brand sprint')
        if len(set(h.lower() for h in HEX_RE.findall(found['palette']))) < 3:
            raise ValueError('brand sprint palette needs at least 3 explicit hex colours')
        if len(_mentions(text, names)) < 2:
            raise ValueError('brand sprint must derive its proposal from at least 2 researched competitors, named')
        if NEUTRAL_RE.search(text):
            raise ValueError('brand sprint must propose a direction, not stay neutral')
        if not STATUS_RE.search(text):
            raise ValueError('brand sprint needs a "Status: proposed" (or "Status: approved" by a named client) line')
    return {
        'outcome': 'passed',
        'competitors': tiers,
        'intake_competitors': [host(u) for u in named['competitor_urls']] + named['competitor_names'],
        'company_links': named['company_urls'],
        'brand_sprint_required': bool(reasons),
        'brand_sprint_reasons': reasons,
    }
