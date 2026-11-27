"""Validate agent-produced live reference research. Does not fetch or run a browser."""
import datetime as dt
import importlib.util
import ipaddress
from pathlib import Path
from urllib.parse import urlsplit


def crawl_module():
    spec = importlib.util.spec_from_file_location('harness_crawl_manifest', Path(__file__).with_name('crawl_manifest.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def public_url(value):
    try:
        url = urlsplit(value)
        host = url.hostname or ''
        if url.scheme not in {'http', 'https'} or not host or url.username or url.password:
            raise ValueError('reference URL must be a public HTTP(S) URL')
        if host.lower() == 'localhost' or host.lower().endswith(('.localhost', '.local', '.internal')) or '.' not in host:
            raise ValueError('reference URL must use a public host')
        try:
            address = ipaddress.ip_address(host)
        except ValueError:
            address = None
        if address and not address.is_global:
            raise ValueError('reference URL must use a public host')
        if url.fragment:
            raise ValueError('reference URL must identify a page without a fragment')
        return value
    except (TypeError, AttributeError) as exc:
        raise ValueError('invalid reference URL') from exc


def validate(root, read_json, schema_errors, digest):
    root = Path(root).resolve()
    inputs = root / 'context/assets/moodboard/references/urls.json'
    output = root / 'context/design/reference-research.json'
    if not inputs.exists() and not inputs.is_symlink():
        if output.exists():
            raise ValueError('reference research is stale: URL manifest missing')
        return None
    if inputs.resolve() != inputs or inputs.is_symlink() or not inputs.is_file():
        raise ValueError('reference URL manifest must be a regular file')
    manifest = read_json(inputs)
    errors = schema_errors(manifest, 'reference-urls')
    if errors:
        raise ValueError('; '.join(errors))
    references = manifest['references']
    ids = [item['id'] for item in references]
    urls = [public_url(item['url']) for item in references]
    if len(set(ids)) != len(ids) or len(set(urls)) != len(urls):
        raise ValueError('duplicate reference URL or ID')
    if not references and not output.exists():
        return None
    if output.resolve() != output or output.is_symlink() or not output.is_file():
        raise ValueError('reference research required for every supplied URL; run ecom-design live research')
    research = read_json(output)
    errors = schema_errors(research, 'reference-research')
    if errors:
        raise ValueError('; '.join(errors))
    if research['manifest_sha256'] != digest(inputs.read_bytes()):
        raise ValueError('reference research URL manifest hash mismatch; inspect changed inputs')
    entries = research['references']
    found = [entry['id'] for entry in entries]
    if len(found) != len(set(found)) or set(found) != set(ids):
        raise ValueError('reference research URL coverage mismatch (missing, duplicate or stale ID)')

    def artifact(record, suffixes):
        relative = record['path']
        path = root / relative
        target = path.resolve()
        base = root / 'context/design'
        if not target.is_relative_to(base) or relative != target.relative_to(root).as_posix():
            raise ValueError('reference research artifact escapes design or is not an exact relative path: ' + relative)
        if path.is_symlink() or not path.is_file() or not path.stat().st_size or path.suffix.lower() not in suffixes:
            raise ValueError('reference research artifact missing, empty or wrong type: ' + relative)
        if digest(path.read_bytes()) != record['sha256']:
            raise ValueError('reference research artifact hash mismatch: ' + relative)
        return path

    by_id = {item['id']: item for item in references}
    blocked = []
    # Storefronts need crawler output (every discovered page type at 390 + 1440 px);
    # an uncaptured site or view fails unless a named human recorded a waiver.
    crawl = crawl_module()
    waivers = crawl.load_waivers(root, read_json, schema_errors)
    crawl_sites = crawl.load_manifest(root, read_json, schema_errors) or {}

    def crawl_site(entry_id, url):
        site = crawl_sites.get(entry_id)
        if site is None:
            raise ValueError('storefront reference has no crawler output; run `bun run crawl:references` (' + crawl.MANIFEST + '): ' + entry_id)
        crawl.check_site(root, site, waivers, digest, url=url)
        return site

    for entry in entries:
        item = by_id[entry['id']]
        if entry['url'] != item['url']:
            raise ValueError('reference research URL mismatch: ' + entry['id'])
        if entry['status'] == 'blocked':
            if not entry.get('blocker', '').strip() or not entry.get('attempt_evidence'):
                raise ValueError('blocked reference requires reason and attempt evidence: ' + entry['id'])
            artifact(entry['attempt_evidence'], {'.txt', '.json', '.html', '.png', '.webp'})
            if item['kind'] == 'storefront' and entry['id'] not in crawl_sites:
                raise ValueError('blocked storefront needs recorded crawler attempts; run `bun run crawl:references`: ' + entry['id'])
            if not crawl.waived(waivers, entry['id'])[0]:
                blocked.append(entry['id'])
            continue
        pages = entry['pages']
        if item['kind'] == 'storefront':
            site = crawl_site(entry['id'], item['url'])
            waived_types = crawl.waived(waivers, entry['id'])[1]
            required = {view for view in crawl.required_views(site) if view[0] not in waived_types}
            pages_at_width = [page for page in pages if page['width'] == crawl.WIDTHS[page['viewport']]]
        else:
            required = {('article', 'desktop')}
            pages_at_width = pages
        observed = {(page['page_type'], page['viewport']) for page in pages_at_width}
        if not required <= observed:
            raise ValueError('reference research missing required page/viewport coverage (390/1440 px): ' + entry['id'] + ': '
                             + ', '.join(sorted(t + '@' + v for t, v in required - observed)))
        for page in pages:
            public_url(page['url'])
            public_url(page['final_url'])
            try:
                captured = dt.datetime.fromisoformat(page['retrieved_at'].replace('Z', '+00:00'))
            except ValueError as exc:
                raise ValueError('reference research retrieval timestamp invalid') from exc
            if captured.tzinfo is None or captured > dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=5):
                raise ValueError('reference research retrieval timestamp needs timezone and cannot be in the future')
            artifact(page['html'], {'.html', '.htm'})
            if item['kind'] == 'storefront':
                if not page.get('screenshot'):
                    raise ValueError('reference research requires a rendered screenshot: ' + entry['id'])
                artifact(page['screenshot'], {'.png', '.jpg', '.jpeg', '.webp'})
            for image in page['image_sources']:
                public_url(image['url'])
            for sheet in page.get('stylesheets', []):
                public_url(sheet['url'])
                artifact(sheet, {'.css'})
    artifact(research['design_system_sheet'], {'.html'})
    if blocked:
        raise ValueError('reference research blocked; capture with `bun run crawl:references -- --headed`, or record a named human waiver '
                         'with a reason in context/research/waivers.json: ' + ', '.join(blocked))
    return research
