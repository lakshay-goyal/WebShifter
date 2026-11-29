"""Client FACTS read from the client repository (never from the model): the brand name that fills template placeholders
in page titles, and the keyword market (country + language) with the file and key it came from.

    client_root_for(path)              the client repository root of a reports dir (context/seo -> repo root), or None
    load_client_fact_files(root)       {relative file: parsed JSON} of CLIENT_FACT_FILES that exist
    client_brand_name(root, extra=())  first brand fact (client-profile, agency.config, bootstrap, package.json), else
                                       the first `extra` candidate without a placeholder, else None
    template_placeholders(text)        placeholder names in `text`: {shop.name}, ${shop.name}, {{ shop.name }}, ...
    resolve_template_text(text, brand) (resolved text, unresolved placeholder names); text without placeholders as is
    resolve_page_placeholders(page, brand)  fill head title / description / og / twitter field records in place
                                       (template_value keeps the template; unresolved_placeholders flags what stays)
    has_unresolved_placeholder(x)      a field record or text that still holds a placeholder (never a keyword seed)
    client_market(root, html_lang)     {'country', 'language', 'country_source', 'language_source'}; US / en last

Standard library only (shared/exploration_contract): exploration (writing the site model) and the reader (keywords,
on-page) both use it.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

CLIENT_FACT_FILES = ('context/bootstrap.json', 'agency.config.json', 'context/client-profile.json', 'context/project.json',
                     'package.json')
CLIENT_ROOT_MARKERS = ('agency.config.json', 'context/bootstrap.json', 'context/client-profile.json', 'package.json')

# {shop.name} / ${shop.name} / {{ shop.name }} / {{shop.name}} (also site., store., brand., siteName, shopName ...).
PLACEHOLDER_PATTERN = re.compile(r'\$?\{\{?\s*([A-Za-z_][\w.]*)\s*\}\}?')
# Placeholder names that mean "the brand / site name" and are filled from client_brand_name().
BRAND_PLACEHOLDER_NAMES = frozenset({
    'shop.name', 'store.name', 'site.name', 'site.title', 'brand', 'brand.name', 'brandname', 'brand_name', 'shopname',
    'shop_name', 'storename', 'store_name', 'sitename', 'site_name', 'sitetitle', 'site_title', 'company', 'company.name',
    'companyname', 'company_name', 'business.name', 'organization.name', 'settings.brand_name', 'config.sitename',
    'siteconfig.name', 'siteconfig.title', 'site.sitename', 'site.sitemetadata.title'})

# (file, key path) of brand facts, in priority order.
BRAND_FACT_KEYS = (('context/client-profile.json', ('display_name',)), ('context/client-profile.json', ('brand_names', 0)),
                   ('agency.config.json', ('settings', 'core', 'brand_name')),
                   ('agency.config.json', ('settings', 'seo', 'organization_name')),
                   ('context/bootstrap.json', ('brand', 'name')), ('context/bootstrap.json', ('brand_name',)),
                   ('context/bootstrap.json', ('brand',)), ('context/project.json', ('brand_name',)),
                   ('package.json', ('displayName',)), ('package.json', ('productName',)))

# (file, key path) of explicit country facts, then currency facts, then address country, then locale facts.
COUNTRY_FACT_KEYS = (('context/bootstrap.json', ('market', 'country')), ('context/bootstrap.json', ('country',)),
                     ('context/bootstrap.json', ('markets', 'country')),
                     ('agency.config.json', ('settings', 'woocommerce', 'country')),
                     ('agency.config.json', ('settings', 'commerce', 'store_country')),
                     ('agency.config.json', ('site', 'country')),
                     ('context/client-profile.json', ('markets', 'country')), ('context/client-profile.json', ('country',)))
CURRENCY_FACT_KEYS = (('context/bootstrap.json', ('market', 'currency')), ('context/bootstrap.json', ('currency',)),
                      ('agency.config.json', ('settings', 'commerce', 'store_currency')),
                      ('agency.config.json', ('settings', 'woocommerce', 'currency')),
                      ('context/client-profile.json', ('markets', 'currency')), ('context/client-profile.json', ('currency',)))
ADDRESS_COUNTRY_FACT_KEYS = (('context/client-profile.json', ('address', 'country')),
                             ('context/client-profile.json', ('business', 'address', 'country')),
                             ('agency.config.json', ('settings', 'email-automation', 'postal_country')))
LOCALE_FACT_KEYS = (('context/bootstrap.json', ('market', 'locale')), ('context/bootstrap.json', ('locale',)),
                    ('agency.config.json', ('site', 'locale')))
LANGUAGE_FACT_KEYS = (('context/bootstrap.json', ('market', 'language')), ('context/bootstrap.json', ('language',)),
                      ('agency.config.json', ('site', 'language')),
                      ('context/client-profile.json', ('markets', 'languages', 'launch', 0)))

CURRENCY_COUNTRY = {'INR': 'IN', 'USD': 'US', 'GBP': 'GB', 'CAD': 'CA', 'AUD': 'AU', 'NZD': 'NZ', 'JPY': 'JP', 'SGD': 'SG',
                    'AED': 'AE', 'ZAR': 'ZA', 'BRL': 'BR', 'MXN': 'MX', 'CHF': 'CH', 'SEK': 'SE', 'PLN': 'PL', 'NOK': 'NO',
                    'DKK': 'DK', 'KRW': 'KR', 'CNY': 'CN', 'HKD': 'HK', 'SAR': 'SA', 'TRY': 'TR', 'PKR': 'PK', 'BDT': 'BD',
                    'LKR': 'LK', 'NPR': 'NP', 'IDR': 'ID', 'MYR': 'MY', 'PHP': 'PH', 'THB': 'TH', 'VND': 'VN', 'NGN': 'NG',
                    'KES': 'KE', 'EGP': 'EG'}  # EUR is shared by many countries: not a country signal
COUNTRY_NAMES = {'india': 'IN', 'united states': 'US', 'usa': 'US', 'united kingdom': 'GB', 'uk': 'GB', 'canada': 'CA',
                 'australia': 'AU', 'germany': 'DE', 'france': 'FR', 'singapore': 'SG', 'united arab emirates': 'AE'}
DEFAULT_COUNTRY, DEFAULT_LANGUAGE = 'US', 'en'


def client_root_for(path):
    """The client repository root of a reports dir (<repo>/context/seo[/exploration] or <repo>/seo_reports), or None."""
    if not path:
        return None
    start = Path(path).resolve()
    for candidate in [start, *start.parents][:4]:
        if any((candidate / marker).is_file() for marker in CLIENT_ROOT_MARKERS):
            return candidate
    return None


def load_client_fact_files(root):
    """{relative file: parsed JSON} of the CLIENT_FACT_FILES under `root` that exist and parse ({} without a root)."""
    out = {}
    if not root:
        return out
    for rel in CLIENT_FACT_FILES:
        path = Path(root) / rel
        try:
            out[rel] = json.loads(path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            continue
    return out


def fact_at(facts, rel, keys):
    """The non-empty string at `keys` in facts[rel], or None."""
    node = facts.get(rel)
    for key in keys:
        if isinstance(key, int):
            node = node[key] if isinstance(node, list) and len(node) > key else None
        else:
            node = node.get(key) if isinstance(node, dict) else None
    return node.strip() if isinstance(node, str) and node.strip() else None


def first_fact(facts, keys):
    """(value, 'file:dotted.key') of the first non-empty fact of `keys`, or (None, None)."""
    for rel, path in keys:
        value = fact_at(facts, rel, path)
        if value:
            return value, rel + ':' + '.'.join(str(k) for k in path)
    return None, None


def template_placeholders(text):
    """Placeholder names in `text` ({shop.name}, ${shop.name}, {{ shop.name }}), lowercased; [] for non-strings."""
    if not isinstance(text, str):
        return []
    return [m.group(1).lower() for m in PLACEHOLDER_PATTERN.finditer(text)]


def client_brand_name(root, extra=(), facts=None):
    """The client's brand name: the first BRAND_FACT_KEYS fact, else the first `extra` candidate (exploration brand
    candidates, the business profile brand) that is not itself a placeholder; None when nothing is known."""
    value, _ = first_fact(facts if facts is not None else load_client_fact_files(root), BRAND_FACT_KEYS)
    if value and not template_placeholders(value):
        return value
    for candidate in extra or ():
        if isinstance(candidate, str) and candidate.strip() and not template_placeholders(candidate):
            return candidate.strip()
    return None


def resolve_template_text(text, brand):
    """(text with brand placeholders filled from `brand`, [placeholder names left unresolved]). A text without
    placeholders comes back unchanged with []; a brand placeholder with no brand stays and is listed."""
    names = template_placeholders(text)
    if not names:
        return text, []
    unresolved = []

    def fill(match):
        name = match.group(1).lower()
        if brand and name in BRAND_PLACEHOLDER_NAMES:
            return brand
        unresolved.append(name)
        return match.group(0)

    return PLACEHOLDER_PATTERN.sub(fill, text), unresolved


HEAD_TEXT_FIELDS = ('title', 'description')
SOCIAL_TEXT_FIELDS = ('og:title', 'og:description', 'og:site_name', 'title', 'description', 'site_name',
                      'twitter:title', 'twitter:description')


def resolve_field_placeholders(field, brand):
    """Fill the brand placeholders of one field record in place: value <- resolved text, template_value <- the template
    as read; placeholders that stay are listed in unresolved_placeholders. True when the record holds a placeholder."""
    if not isinstance(field, dict) or not template_placeholders(field.get('value')):
        return False
    template = field.get('value')
    resolved, unresolved = resolve_template_text(template, brand)
    field.setdefault('template_value', template)
    field['value'] = resolved
    if unresolved:
        field['unresolved_placeholders'] = unresolved
    else:
        field.pop('unresolved_placeholders', None)
    return True


def resolve_page_placeholders(page, brand):
    """resolve_field_placeholders() on a page record's head title / description and og / twitter text tags; the
    number of fields that held a placeholder."""
    head = page.get('head') if isinstance(page, dict) else None
    if not isinstance(head, dict):
        return 0
    count = sum(resolve_field_placeholders(head.get(name), brand) for name in HEAD_TEXT_FIELDS)
    for group in ('og', 'twitter'):
        tags = head.get(group)
        if isinstance(tags, dict):
            count += sum(resolve_field_placeholders(tags.get(name), brand) for name in SOCIAL_TEXT_FIELDS)
    return count


def has_unresolved_placeholder(value_or_field):
    """True for a field record flagged unresolved_placeholders, or a text that still holds a placeholder."""
    if isinstance(value_or_field, dict):
        return bool(value_or_field.get('unresolved_placeholders')) or bool(template_placeholders(value_or_field.get('value')))
    return bool(template_placeholders(value_or_field))


def country_of(value):
    """ISO alpha-2 country of a country fact ('IN', 'India', 'in')."""
    text = (value or '').strip()
    if len(text) == 2 and text.isalpha():
        return text.upper()
    return COUNTRY_NAMES.get(text.lower())


def locale_parts(value):
    """('en', 'IN') of 'en-IN' / 'en_IN'; ('en', None) of 'en'; (None, None) of anything else."""
    match = re.fullmatch(r'\s*([A-Za-z]{2,3})(?:[-_]([A-Za-z]{2}))?\s*', value or '')
    if not match:
        return None, None
    return match.group(1).lower(), (match.group(2) or '').upper() or None


def client_market(root, html_lang=None, facts=None):
    """The keyword market of the client from its facts, with where each half came from:
    country   explicit country (bootstrap, agency.config, client-profile) > store currency (INR -> IN) > business address
              country > locale region (bootstrap / agency.config locale, then <html lang> en-IN) > US (default)
    language  explicit language (bootstrap, agency.config, client-profile launch language) > locale / <html lang>
              language > en (default)."""
    facts = facts if facts is not None else load_client_fact_files(root)
    country = country_source = None
    value, source = first_fact(facts, COUNTRY_FACT_KEYS)
    if value and country_of(value):
        country, country_source = country_of(value), source
    if not country:
        value, source = first_fact(facts, CURRENCY_FACT_KEYS)
        if value and CURRENCY_COUNTRY.get(value.upper()):
            country, country_source = CURRENCY_COUNTRY[value.upper()], f'{source} (currency {value.upper()})'
    if not country:
        value, source = first_fact(facts, ADDRESS_COUNTRY_FACT_KEYS)
        if value and country_of(value):
            country, country_source = country_of(value), source
    locales = [first_fact(facts, LOCALE_FACT_KEYS), (html_lang, '<html lang>') if html_lang else (None, None)]
    if not country:
        for value, source in locales:
            region = locale_parts(value)[1]
            if region:
                country, country_source = region, f'{source} ({value})'
                break
    language = language_source = None
    value, source = first_fact(facts, LANGUAGE_FACT_KEYS)
    if value and locale_parts(value)[0]:
        language, language_source = locale_parts(value)[0], source
    if not language:
        for value, source in locales:
            lang = locale_parts(value)[0]
            if lang:
                language, language_source = lang, f'{source} ({value})'
                break
    return {'country': country or DEFAULT_COUNTRY, 'country_source': country_source or 'default',
            'language': language or DEFAULT_LANGUAGE, 'language_source': language_source or 'default'}
