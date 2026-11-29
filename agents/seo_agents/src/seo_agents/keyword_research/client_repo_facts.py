"""Client repository facts for the business-profile packet: brand names from client config and main-content evidence.

The static crawl of a storefront shell often captures only navigation text (no brand, no product category), so the
business profile had nothing to ground itself in. The client checkout usually knows more:

    context/client-profile.json   brand / brand_names / display_name, what the company sells, audience, positioning
    context/project.json          display_name
    agency.config.json            site.title (WordPress-style agency config)
    package.json                  displayName / productName (never the npm `name`: that is usually a starter slug)
    context/catalog/normalized.json   product titles and category labels (the client's catalog)

client_repo_facts(reports_root) finds the checkout from the output root (<client>/context/seo) and returns a bounded
dict (CLIENT_FACTS_MAX_CHARS of JSON at most); {} when no checkout or nothing useful is found.
"""

from __future__ import annotations

from collections import Counter
import json
from pathlib import Path
import re

CLIENT_FACTS_MAX_CHARS = 6000
MAX_BRAND_NAMES = 4
MAX_CATEGORIES = 12
MAX_PRODUCT_TITLES = 30
MAX_TEXT_CHARS = 300
MAX_ROOT_DEPTH = 4
ABOUT_KEYS = ('company', 'genre', 'positioning', 'audience', 'markets', 'product_types', 'market')


def _read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def _clean(text, limit=MAX_TEXT_CHARS):
    if not isinstance(text, str):
        return None
    text = re.sub(r'\s+', ' ', text).strip()
    return text[:limit] or None


def find_client_root(reports_root):
    """The client checkout that holds `reports_root` (an ancestor with context/ or agency.config.json), else None."""
    if not reports_root:
        return None
    start = Path(reports_root).resolve()
    for candidate in [start, *start.parents][:MAX_ROOT_DEPTH + 1]:
        if (candidate / 'agency.config.json').is_file() or (candidate / 'context' / 'client-profile.json').is_file() \
                or (candidate / 'context' / 'project.json').is_file():
            return candidate
    return None


def client_brand_names(root):
    """Brand names stated by the client's own config files, most authoritative first (deduplicated)."""
    root = Path(root)
    names = []
    profile = _read_json(root / 'context' / 'client-profile.json') or {}
    if isinstance(profile, dict):
        brand = profile.get('brand')
        names += [brand] if isinstance(brand, str) else []
        names += [n for n in profile.get('brand_names') or [] if isinstance(n, str)]
        names += [profile.get('display_name')]
    project = _read_json(root / 'context' / 'project.json') or {}
    names += [project.get('display_name')] if isinstance(project, dict) else []
    config = _read_json(root / 'agency.config.json') or {}
    site = config.get('site') if isinstance(config, dict) else None
    names += [site.get('title')] if isinstance(site, dict) else []
    package = _read_json(root / 'package.json') or {}
    if isinstance(package, dict):
        names += [package.get('displayName'), package.get('productName')]
    seen, out = set(), []
    for name in names:
        name = _clean(name, 80)
        if name and name.casefold() not in seen:
            seen.add(name.casefold())
            out.append(name)
    return out[:MAX_BRAND_NAMES]


def _category_labels(product):
    labels = []
    category = product.get('category')
    for item in ([category] if category else []) + list(product.get('categories') or []):
        if isinstance(item, dict):
            item = item.get('label') or item.get('name') or item.get('id')
        if isinstance(item, str) and item.strip():
            labels.append(item.replace('-', ' ').strip() if ' ' not in item else item.strip())
    return labels


def catalog_summary(root):
    """{'product_count', 'categories': [{'label', 'products'}], 'product_titles'} from the client catalog, else {}."""
    catalog = _read_json(Path(root) / 'context' / 'catalog' / 'normalized.json')
    products = catalog.get('products') if isinstance(catalog, dict) else catalog
    if not isinstance(products, list):
        return {}
    products = [p for p in products if isinstance(p, dict)]
    counts = Counter(label for p in products for label in _category_labels(p)[:1])
    titles, seen = [], set()
    # One title per category first (round robin), so a 120-chair category does not hide the others.
    by_category = {}
    for product in products:
        title = _clean(product.get('title'), 120)
        if title and title.casefold() not in seen:
            seen.add(title.casefold())
            by_category.setdefault((_category_labels(product) or [''])[0], []).append(title)
    while len(titles) < MAX_PRODUCT_TITLES and any(by_category.values()):
        for bucket in by_category.values():
            if bucket and len(titles) < MAX_PRODUCT_TITLES:
                titles.append(bucket.pop(0))
    if not titles and not counts:
        return {}
    return {'product_count': len(products),
            'categories': [{'label': label, 'products': n} for label, n in counts.most_common(MAX_CATEGORIES)],
            'product_titles': titles}


def _about(root):
    profile = _read_json(Path(root) / 'context' / 'client-profile.json')
    if not isinstance(profile, dict):
        return {}
    about = {}
    for key in ABOUT_KEYS:
        value = profile.get(key)
        if isinstance(value, str):
            value = _clean(value)
        elif isinstance(value, dict):
            value = {k: (_clean(v) if isinstance(v, str) else v) for k, v in value.items()
                     if isinstance(v, (str, list)) and v}
            value = {k: (v[:5] if isinstance(v, list) else v) for k, v in value.items()} or None
        elif isinstance(value, list):
            value = [_clean(v, 120) for v in value if isinstance(v, str)][:5] or None
        else:
            value = None
        if value:
            about[key] = value
    return about


def _fit(facts, limit):
    """Drop the least important evidence until the JSON fits `limit` chars."""
    size = lambda: len(json.dumps(facts, ensure_ascii=False))  # noqa: E731
    catalog = facts.get('catalog') or {}
    while size() > limit and catalog.get('product_titles'):
        catalog['product_titles'] = catalog['product_titles'][:-5] if len(catalog['product_titles']) > 5 else []
    while size() > limit and catalog.get('categories'):
        catalog['categories'] = catalog['categories'][:-2]
    for key in ('markets', 'audience', 'company', 'positioning', 'genre', 'product_types', 'market'):
        if size() <= limit:
            break
        (facts.get('about') or {}).pop(key, None)
    return facts if size() <= limit else {'brand_names': facts.get('brand_names') or []}


def client_repo_facts(reports_root, limit=CLIENT_FACTS_MAX_CHARS):
    """Bounded client facts for the business-profile packet ({} when no checkout or nothing useful)."""
    root = find_client_root(reports_root)
    if root is None:
        return {}
    facts = {'source': 'client repository config and catalog (owner-provided facts)',
             'brand_names': client_brand_names(root), 'about': _about(root), 'catalog': catalog_summary(root)}
    facts = {k: v for k, v in facts.items() if v}
    if set(facts) <= {'source'}:
        return {}
    return _fit(facts, limit)
