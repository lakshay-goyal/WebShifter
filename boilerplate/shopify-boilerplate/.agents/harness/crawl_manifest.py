"""Validate crawler output and human capture waivers. Does not fetch or run a browser.

crawl-references.mjs writes context/design/reference-research/crawl-manifest.json; an
equivalent hand-recorded browser session (mode "mcp-browser") uses the same schema.
A site passes only when every discovered page type (plus home/collection/product) was
captured at 390 px and 1440 px, or a named human waived the gap with a reason.
"""
import datetime as dt
import re
from pathlib import Path

MANIFEST = 'context/design/reference-research/crawl-manifest.json'
WAIVERS = 'context/research/waivers.json'
CORE_PAGE_TYPES = ('home', 'collection', 'product')
WIDTHS = {'mobile': 390, 'desktop': 1440}
# A waiver records a human decision; an agent or tool cannot approve its own gap.
AUTOMATED = re.compile(r'\b(?:agent|claude|codex|gpt|copilot|assistant|bot|automated|automation|harness|crawler|llm)\b', re.I)


def _date(value, label):
    try:
        parsed = dt.date.fromisoformat(str(value)[:10])
    except ValueError as exc:
        raise ValueError(label + ' date invalid') from exc
    if parsed > dt.datetime.now(dt.timezone.utc).date() + dt.timedelta(days=1):
        raise ValueError(label + ' date cannot be in the future')
    return parsed


def _regular(path, label):
    if path.is_symlink() or not path.is_file() or path.resolve() != path:
        raise ValueError(label + ' must be a regular file: ' + path.as_posix())


def artifact(root, record, suffixes, digest, base='context/design'):
    relative = record['path']
    path = root / relative
    target = path.resolve()
    if not target.is_relative_to(root / base) or relative != target.relative_to(root).as_posix():
        raise ValueError('crawl artifact escapes ' + base + ' or is not an exact relative path: ' + relative)
    if path.is_symlink() or not path.is_file() or not path.stat().st_size or path.suffix.lower() not in suffixes:
        raise ValueError('crawl artifact missing, empty or wrong type: ' + relative)
    if digest(path.read_bytes()) != record['sha256']:
        raise ValueError('crawl artifact hash mismatch: ' + relative)
    return path


def load_waivers(root, read_json, schema_errors):
    """Return {site_id: [waiver, ...]}; every waiver needs a named human approver and reason."""
    root = Path(root).resolve()
    path = root / WAIVERS
    if not path.exists() and not path.is_symlink():
        return {}
    _regular(path, 'research waivers')
    data = read_json(path)
    errors = schema_errors(data, 'research-waivers')
    if errors:
        raise ValueError('; '.join(errors))
    result = {}
    for waiver in data['waivers']:
        if AUTOMATED.search(waiver['approved_by']):
            raise ValueError('research waiver must be approved by a named human, not an agent or tool: ' + waiver['site_id'])
        _date(waiver['approved_at'], 'research waiver approval')
        result.setdefault(waiver['site_id'], []).append(waiver)
    return result


def waived(waivers, site_id):
    """(whole_site_waived, waived_page_types) for one site."""
    entries = waivers.get(site_id, [])
    whole = any('page_types' not in w for w in entries)
    types = {t for w in entries for t in w.get('page_types', [])}
    return whole, types


def load_manifest(root, read_json, schema_errors):
    """Return {site_id: site} from the crawl manifest, or None when it does not exist."""
    root = Path(root).resolve()
    path = root / MANIFEST
    if not path.exists() and not path.is_symlink():
        return None
    _regular(path, 'crawl manifest')
    data = read_json(path)
    errors = schema_errors(data, 'crawl-manifest')
    if errors:
        raise ValueError('; '.join(errors))
    ids = [site['id'] for site in data['sites']]
    if len(ids) != len(set(ids)):
        raise ValueError('crawl manifest has duplicate site IDs')
    return {site['id']: site for site in data['sites']}


def required_views(site):
    """Every discovered page type except `other`, plus the core types, at both widths."""
    types = (set(CORE_PAGE_TYPES) | set(site['discovered_page_types'])) - {'other'}
    return {(page_type, viewport) for page_type in types for viewport in WIDTHS}


def check_site(root, site, waivers, digest, url=None):
    """Verify one site's captures; return the captured page types.

    Raises unless every required view exists at the exact width or is covered by a
    recorded human waiver. A blocked site without a whole-site waiver always fails.
    """
    root = Path(root).resolve()
    site_id = site['id']
    if url is not None and site['url'] != url:
        raise ValueError('crawl manifest URL mismatch for ' + site_id)
    for page in site['pages']:
        if page['width'] != WIDTHS[page['viewport']]:
            raise ValueError(f"crawl capture for {site_id} must use {WIDTHS[page['viewport']]} px for {page['viewport']}: {page['url']}")
        try:
            captured = dt.datetime.fromisoformat(page['retrieved_at'].replace('Z', '+00:00'))
        except ValueError as exc:
            raise ValueError('crawl capture timestamp invalid: ' + site_id) from exc
        if captured.tzinfo is None or captured > dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=5):
            raise ValueError('crawl capture timestamp needs timezone and cannot be in the future: ' + site_id)
        artifact(root, page['html'], {'.html', '.htm'}, digest)
        artifact(root, page['screenshot'], {'.png', '.jpg', '.jpeg', '.webp'}, digest)
        artifact(root, page['computed'], {'.json'}, digest)
    observed = {(page['page_type'], page['viewport']) for page in site['pages']}
    whole, waived_types = waived(waivers, site_id)
    if whole:
        return {page_type for page_type, _ in observed}
    if site['outcome'] == 'blocked' or not site['pages']:
        reason = site.get('blocker') or 'no captures'
        raise ValueError(f'site {site_id} was not captured ({reason}); rerun `bun run crawl:references -- --only {site_id} --headed` '
                         'or record a human waiver with a reason in ' + WAIVERS)
    missing = sorted(required_views(site) - observed - {(t, v) for t in waived_types for v in WIDTHS})
    if missing:
        raise ValueError(f'site {site_id} missing required captures: ' + ', '.join(t + '@' + v for t, v in missing)
                         + '; recrawl (raise --max-pages or use --headed) or record a page-type waiver in ' + WAIVERS)
    return {page_type for page_type, _ in observed}
