"""Keyword research settings: market and research targets from CLI values or the SEO_KEYWORD_* settings.

    market_from(...)    Market (country, location code, language) - CLI value > SEO_KEYWORD_* override > client facts
                        (shared/exploration_contract/client_facts.py) > SEO_KEYWORD_* default; market_source says which
    targets_from(...)   ResearchTargets with max_iterations from the CLI or SEO_KEYWORD_MAX_ITERATIONS

The numeric SEO_KEYWORD_* limits are read with setting_int(name, empty_means_default=True) (utils/config.py).
"""

from __future__ import annotations

from dataclasses import replace

from seo_agents.shared.errors.exceptions import ConfigurationError
from seo_agents.shared.exploration_contract.client_facts import client_market
from seo_agents.keyword_research.keyword_domain_models import Market, ResearchTargets
from seo_agents.utils.config import setting_int, setting_is_overridden, setting_text

LANGUAGE_NAMES = {'en': 'English', 'es': 'Spanish', 'fr': 'French', 'de': 'German', 'it': 'Italian', 'pt': 'Portuguese',
                  'nl': 'Dutch', 'hi': 'Hindi', 'ja': 'Japanese', 'ko': 'Korean', 'zh': 'Chinese', 'ar': 'Arabic',
                  'ru': 'Russian', 'pl': 'Polish', 'sv': 'Swedish', 'tr': 'Turkish'}
MISSING_MODEL_KEY_FOR_KEYWORDS_MESSAGE = ('OPENROUTER_API_KEY is not set: the keyword stage needs a model to profile the business and propose '
                                          'keywords. Set it in .env (no keywords are invented without one).')


class KeywordResearchConfigError(ConfigurationError):
    """The stage cannot run (e.g. no OPENROUTER_API_KEY for the generator)."""


# DataForSEO location_code / Google Ads geo target constant = 2000 + ISO-3166 numeric code.
LOCATION_CODES = {'US': 2840, 'IN': 2356, 'GB': 2826, 'CA': 2124, 'AU': 2036, 'NZ': 2554, 'IE': 2372, 'DE': 2276,
                  'FR': 2250, 'ES': 2724, 'IT': 2380, 'NL': 2528, 'BR': 2076, 'MX': 2484, 'JP': 2392, 'KR': 2410,
                  'SG': 2702, 'AE': 2784, 'SA': 2682, 'ZA': 2710, 'PK': 2586, 'BD': 2050, 'LK': 2144, 'NP': 2524,
                  'MY': 2458, 'ID': 2360, 'PH': 2608, 'TH': 2764, 'VN': 2704, 'NG': 2566, 'KE': 2404, 'EG': 2818,
                  'CH': 2756, 'SE': 2752, 'NO': 2578, 'DK': 2208, 'PL': 2616, 'TR': 2792, 'HK': 2344, 'CN': 2156}


def market_from(country=None, location_code=None, language=None, *, client_root=None, html_lang=None, environment=None):
    """Market: CLI value > SEO_KEYWORD_* environment override > client facts (client_facts.client_market: bootstrap,
    agency.config, store currency, address, <html lang>) > the SEO_KEYWORD_* default (US / en). `market_source` says
    where country and language came from."""
    env = environment
    derived = client_market(client_root, html_lang) if (client_root or html_lang) else None
    sources = {}

    def overridden(name):
        return setting_is_overridden(name, env) and setting_text(name, environment=env) != ''

    def pick(cli_value, name, fact_key):
        if cli_value:
            sources[name] = 'cli'
            return cli_value
        if overridden(name):
            sources[name] = 'env:' + name
            return setting_text(name, environment=env)
        if derived and derived[fact_key + '_source'] != 'default':
            sources[name] = derived[fact_key + '_source']
            return derived[fact_key]
        sources[name] = 'default'
        return setting_text(name, empty_means_default=True, environment=env)

    country = pick(country, 'SEO_KEYWORD_COUNTRY', 'country').upper()
    language = pick(language, 'SEO_KEYWORD_LANGUAGE', 'language').lower()
    configured_location = int(setting_int('SEO_KEYWORD_LOCATION_CODE', empty_means_default=True, environment=env))
    if location_code:
        location = int(location_code)
    elif overridden('SEO_KEYWORD_LOCATION_CODE') or sources['SEO_KEYWORD_COUNTRY'] == 'default':
        location = configured_location
    else:
        location = LOCATION_CODES.get(country, configured_location)
    source = f"country={sources['SEO_KEYWORD_COUNTRY']}; language={sources['SEO_KEYWORD_LANGUAGE']}"
    return Market(country=country, location_code=location, language_code=language,
                  language_name=LANGUAGE_NAMES.get(language, language), market_source=source)


def market_for_reports(reports):
    """market_from() with the client facts of the repository the reports belong to and the site's <html lang>
    (the home page's first, then any page's)."""
    from seo_agents.shared.exploration_contract.client_facts import client_root_for, locale_parts
    from seo_agents.shared.exploration_contract.page_field_record import head_field_value
    pages = sorted((getattr(reports, 'pages', None) or {}).values(), key=lambda p: (p.get('url') or p.get('route')) != '/')
    langs = [head_field_value(page, 'lang') for page in pages]
    html_lang = next((lang for lang in langs if isinstance(lang, str) and locale_parts(lang)[0]), None)
    return market_from(client_root=client_root_for(getattr(reports, 'root', None)), html_lang=html_lang)


def targets_from(targets=None, max_iterations=None):
    """Explicit max_iterations > explicit targets > SEO_KEYWORD_MAX_ITERATIONS (0 = the ResearchTargets default)."""
    explicit = targets is not None
    targets = targets or ResearchTargets()
    iterations = max_iterations or (0 if explicit else setting_int('SEO_KEYWORD_MAX_ITERATIONS', empty_means_default=True))
    return replace(targets, max_iterations=iterations) if iterations else targets
