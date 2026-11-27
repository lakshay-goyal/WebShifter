"""Validate crawler output and human capture waivers. Does not fetch or run a browser.

crawl-references.mjs writes context/design/reference-research/crawl-manifest.json; an
equivalent hand-recorded browser session (mode "mcp-browser") uses the same schema.
A site passes only when every discovered page type (plus home/collection/product) was
captured at 390 px and 1440 px, or the owner waived the gap with a signed approval.

A waiver entry is {site_id, page_types?, reason, approval: {path, sha256}}. The approval is a
record the HUMAN signs with `cli.py approve --waiver <site_id> --key <ssh key>`; its subject is
the canonical hash of the entry without `approval` (quality.value_hash).
"""
import datetime as dt
import importlib.util
from pathlib import Path
import sys

MANIFEST = 'context/design/reference-research/crawl-manifest.json'
WAIVERS = 'context/research/waivers.json'
CORE_PAGE_TYPES = ('home', 'collection', 'product')
WIDTHS = {'mobile': 390, 'desktop': 1440}


def _quality():
    """The shared quality module (same instance cli.py uses, so approvals verify identically)."""
    path = Path(__file__).with_name('quality.py').resolve()
    module = sys.modules.get('harness_quality')
    if module is None or not getattr(module, '__file__', None) or Path(module.__file__).resolve() != path:
        spec = importlib.util.spec_from_file_location('harness_quality', path)
        module = importlib.util.module_from_spec(spec)
        sys.modules['harness_quality'] = module
        spec.loader.exec_module(module)
    return module


def waiver_subject(waiver):
    """Approval subject for one waiver entry: its content without the approval reference."""
    return _quality().value_hash({k: v for k, v in waiver.items() if k != 'approval'})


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


def _waiver_data(root, read_json, schema_errors):
    path = Path(root).resolve() / WAIVERS
    if not path.exists() and not path.is_symlink():
        return None
    _regular(path, 'research waivers')
    data = read_json(path)
    errors = schema_errors(data, 'research-waivers')
    if errors:
        raise ValueError('; '.join(errors))
    return data


def waiver_subjects(root, read_json, schema_errors, site_id=None):
    """[{site_id, page_types, subject, approved, command}] for the owner to sign."""
    data = _waiver_data(root, read_json, schema_errors) or {'waivers': []}
    rows = []
    for waiver in data['waivers']:
        if site_id is not None and waiver['site_id'] != site_id:
            continue
        rows.append({'site_id': waiver['site_id'], 'page_types': waiver.get('page_types', 'whole site'),
                     'subject': waiver_subject(waiver), 'approved': 'approval' in waiver,
                     'command': 'python3 .agents/harness/cli.py approve --waiver ' + waiver['site_id'] + ' --reviewer <principal> --key <ssh key>'})
    return rows


def load_waivers(root, read_json, schema_errors):
    """Return {site_id: [waiver, ...]}; every waiver needs a reason and an owner-signed approval."""
    root = Path(root).resolve()
    data = _waiver_data(root, read_json, schema_errors)
    if data is None:
        return {}
    approval = _quality().approval
    result = {}
    for waiver in data['waivers']:
        if not isinstance(waiver.get('approval'), dict):
            raise ValueError('research waiver for ' + waiver['site_id'] + ' is not approved; stop and ask the owner to run: '
                             'python3 .agents/harness/cli.py approve --waiver ' + waiver['site_id'] + ' --reviewer <principal> --key <ssh key>')
        try:
            approval(root, waiver['approval'], [waiver_subject(waiver)])
        except ValueError as exc:
            raise ValueError('research waiver for ' + waiver['site_id'] + ' lacks a valid owner-signed approval: ' + str(exc)) from exc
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
