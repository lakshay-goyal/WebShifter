"""provider_status(): which data and model providers this run can use, and what each missing one would unlock.

Shared by `seo-agents doctor`, the run manifest and the keyword stage's degraded message. A provider is active
when every variable it needs is set (non-blank), with the same rules the clients use for `available`:

    dataforseo      DATAFORSEO_LOGIN + DATAFORSEO_PASSWORD (Google Trends runs through it)
    google_ads      developer token, client id, client secret, refresh token, customer id
    search_console  GSC_CLIENT_ID, GSC_CLIENT_SECRET, GSC_REFRESH_TOKEN and GSC_SITE_URL
    autocomplete    the SEO_KEYWORD_AUTOCOMPLETE switch (free, rate-limited)
    typesafe_jev    TYPESAFE_API_KEY (without it the keyword judge is heuristic-only)
    pagespeed       PAGESPEED_API_KEY;  crux  CRUX_API_KEY or PAGESPEED_API_KEY
    langfuse        LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY

The `llm` entry describes the model provider (external_service_clients/llm_providers). utils/ is the bottom layer and
cannot import it, so the caller passes it as `llm=(active, note)`; without it a key-only fallback is reported.
"""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass

from seo_agents.utils.config import setting_flag

KEYWORD_PROVIDERS = ('dataforseo', 'google_ads', 'search_console')


@dataclass(frozen=True)
class ProviderStatus:
    name: str
    active: bool
    missing: tuple = ()
    unlocks: str = ''

    def to_json(self):
        data = asdict(self)
        data['missing'] = list(self.missing)
        return data


# name -> (required variables, what it unlocks)
CREDENTIAL_PROVIDERS = {
    'dataforseo': (('DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD'), 'volume, difficulty, SERP, trends'),
    'google_ads': (('GOOGLE_ADS_DEVELOPER_TOKEN', 'GOOGLE_ADS_CLIENT_ID', 'GOOGLE_ADS_CLIENT_SECRET',
                    'GOOGLE_ADS_REFRESH_TOKEN', 'GOOGLE_ADS_CUSTOMER_ID'), 'Ads volume, bids, keyword ideas'),
    'search_console': (('GSC_CLIENT_ID', 'GSC_CLIENT_SECRET', 'GSC_REFRESH_TOKEN', 'GSC_SITE_URL'),
                       'the queries the site already ranks for'),
    'typesafe_jev': (('TYPESAFE_API_KEY',), 'the keyword judge (heuristic-only without it)'),
    'pagespeed': (('PAGESPEED_API_KEY',), 'Lighthouse lab data for public URLs in performance/index.md'),
    'langfuse': (('LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY'), 'Langfuse tracing'),
}


def blank(environment, name):
    return not (environment.get(name) or '').strip()


def missing_of(environment, names):
    return tuple(name for name in names if blank(environment, name))


def fallback_llm_status(environment):
    provider = (environment.get('SEO_LLM_PROVIDER') or '').strip().lower()
    if provider == 'none':
        return False, 'none (SEO_LLM_PROVIDER=none: no model calls)'
    if provider in ('', 'auto'):
        provider = 'openrouter' if not blank(environment, 'OPENROUTER_API_KEY') else 'harness'
    if provider == 'openrouter' and blank(environment, 'OPENROUTER_API_KEY'):
        return False, 'openrouter (OPENROUTER_API_KEY is not set)'
    return True, provider


def provider_status(environment=None, *, llm=None) -> list[ProviderStatus]:
    """Every provider, in display order. `llm` = (active, note) from the model provider selection."""
    environment = os.environ if environment is None else environment
    llm_active, llm_note = llm if llm is not None else fallback_llm_status(environment)
    statuses = [ProviderStatus('llm', bool(llm_active), (), str(llm_note))]
    for name in ('dataforseo', 'search_console', 'google_ads'):
        names, unlocks = CREDENTIAL_PROVIDERS[name]
        missing = missing_of(environment, names)
        statuses.append(ProviderStatus(name, not missing, missing, unlocks))
    autocomplete = setting_flag('SEO_KEYWORD_AUTOCOMPLETE', environment=environment)
    statuses.append(ProviderStatus('autocomplete', autocomplete, () if autocomplete else ('SEO_KEYWORD_AUTOCOMPLETE',),
                                   'keyword suggestions (free, rate-limited)'))
    for name in ('typesafe_jev', 'pagespeed'):
        names, unlocks = CREDENTIAL_PROVIDERS[name]
        missing = missing_of(environment, names)
        statuses.append(ProviderStatus(name, not missing, missing, unlocks))
    crux_active = not blank(environment, 'CRUX_API_KEY') or not blank(environment, 'PAGESPEED_API_KEY')
    statuses.append(ProviderStatus('crux', crux_active, () if crux_active else ('CRUX_API_KEY',),
                                   'field Web Vitals per page in performance/index.md (PAGESPEED_API_KEY also works)'))
    names, unlocks = CREDENTIAL_PROVIDERS['langfuse']
    missing = missing_of(environment, names)
    statuses.append(ProviderStatus('langfuse', not missing, missing, unlocks))
    return statuses


def degraded_keyword_message(statuses):
    """The one-line reason keyword metrics are unavailable, or None once any keyword data provider is active."""
    missing = {s.name: s.missing for s in statuses if s.name in KEYWORD_PROVIDERS and not s.active}
    if len(missing) < len(KEYWORD_PROVIDERS):
        return None
    return ('keyword metrics: unavailable (no DataForSEO, Google Ads or Search Console credentials). '
            'Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD for volume, difficulty, SERP and trends; '
            'GSC_CLIENT_ID, GSC_CLIENT_SECRET, GSC_REFRESH_TOKEN and GSC_SITE_URL for the queries the site already ranks for. '
            'Run `seo-agents doctor` to check.')


def status_table(statuses):
    """The `seo-agents doctor` text table."""
    rows = [('provider', 'active', 'missing / note')]
    for status in statuses:
        if status.name == 'llm' or not status.missing:
            note = status.unlocks
        else:
            shown = ', '.join(status.missing[:4]) + (' (+' + str(len(status.missing) - 4) + ' more)'
                                                     if len(status.missing) > 4 else '')
            note = shown + '  -> ' + status.unlocks
        rows.append((status.name, 'yes' if status.active else 'no', note))
    width = max(len(row[0]) for row in rows) + 2
    return '\n'.join(row[0].ljust(width) + row[1].ljust(8) + row[2] for row in rows)
