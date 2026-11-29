"""provider_status(): which keyword data / model providers are active, from the environment alone."""

from seo_agents.utils.provider_status import KEYWORD_PROVIDERS, degraded_keyword_message, provider_status


def by_name(environment, **options):
    return {status.name: status for status in provider_status(environment, **options)}


def test_dataforseo_needs_both_variables():
    assert by_name({'DATAFORSEO_LOGIN': 'a', 'DATAFORSEO_PASSWORD': 'b'})['dataforseo'].active
    only_login = by_name({'DATAFORSEO_LOGIN': 'a'})['dataforseo']
    assert not only_login.active and only_login.missing == ('DATAFORSEO_PASSWORD',)


def test_search_console_needs_the_site_url():
    oauth = {'GSC_CLIENT_ID': 'a', 'GSC_CLIENT_SECRET': 'b', 'GSC_REFRESH_TOKEN': 'c'}
    assert by_name(oauth)['search_console'].missing == ('GSC_SITE_URL',)
    assert by_name({**oauth, 'GSC_SITE_URL': 'sc-domain:example.com'})['search_console'].active


def test_every_provider_is_listed_and_github_is_gone():
    statuses = by_name({})
    for name in ('llm', 'dataforseo', 'google_ads', 'search_console', 'autocomplete', 'typesafe_jev', 'pagespeed',
                 'crux', 'langfuse'):
        assert name in statuses
    assert 'github' not in statuses
    assert statuses['autocomplete'].active          # on by default, no credential needed


def test_llm_entry_comes_from_the_caller():
    assert by_name({}, llm=(True, 'harness'))['llm'].unlocks == 'harness'
    assert by_name({'OPENROUTER_API_KEY': 'k'})['llm'].active


def test_degraded_message_names_the_missing_variables_until_one_provider_is_active():
    message = degraded_keyword_message(provider_status({}))
    assert 'DATAFORSEO_LOGIN' in message and 'GSC_SITE_URL' in message and 'seo-agents doctor' in message
    active = provider_status({'DATAFORSEO_LOGIN': 'a', 'DATAFORSEO_PASSWORD': 'b'})
    assert degraded_keyword_message(active) is None
    assert set(KEYWORD_PROVIDERS) == {'dataforseo', 'google_ads', 'search_console'}
