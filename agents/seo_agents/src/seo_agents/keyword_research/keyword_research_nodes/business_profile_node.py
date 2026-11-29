"""BusinessProfileNode ('business_profile'): outer graph step 2, one business profile for the whole site.

generator.profile_business() reads the site packet once. When it fails, a minimal profile is built from what the
exploration already knows (brand candidate, site type guess). Competitor domains given on the CLI are merged in.

Harness provider: an unanswered profile (PendingLlmTask) is not a failure. The minimal profile only keeps the later
nodes well-formed; `business_pending` tells ResearchLoopNode not to build ideation tasks on it, so this round emits the
profile task (plus independent work) and the next round researches with the real profile.
"""

from __future__ import annotations

from dataclasses import replace

from seo_agents.external_service_clients.llm_providers.harness_task_protocol import PendingLlmTask
from seo_agents.keyword_research.keyword_domain_models import BusinessProfile
from seo_agents.keyword_research.keyword_text_normalization import host_without_www_or_none
from seo_agents.shared.errors.error_reporting import describe_error
from seo_agents.shared.workflow_support.step_logger import done, log, start


def minimal_profile(packet):
    """Profile from what the exploration knows: the first brand candidate (client-config brand first), else the domain."""
    return BusinessProfile(brand=(packet.get('brand_candidates') or [packet.get('domain') or 'site'])[0],
                           site_type=packet.get('site_type_guess') or 'other', offering='')


class BusinessProfileNode:
    """Node: one business profile for the whole site (+ CLI competitors)."""

    def __init__(self, components):
        """components: KeywordResearchComponents, gives the (lazily built) generator."""
        self.components = components

    def __call__(self, state):
        begun = start('keyword research: business profile')
        market, warnings = state['market'], list(state.get('warnings') or [])
        pending = None
        try:
            business = self.components.generator.profile_business(state['site_packet'], market)
        except PendingLlmTask as task:
            pending = str(task.task_id)
            log(f'keyword research: business profile is pending harness task {pending}; page research waits for it')
            warnings.append(f'business profile pending (harness task {pending}); keyword ideation waits for the answer')
            business = minimal_profile(state['site_packet'])
        except Exception as error:  # noqa: BLE001 - fall back to what the exploration already knows
            log(f'keyword research: profile_business failed ({describe_error(error)}); using a minimal profile')
            warnings.append(f'business profile failed ({type(error).__name__}); minimal profile from the exploration used')
            business = minimal_profile(state['site_packet'])
        competitors = list(business.competitors or [])
        for item in state.get('cli_competitors') or []:
            domain = host_without_www_or_none(item)
            if domain and domain not in competitors and domain != state.get('own_domain'):
                competitors.append(domain)
        business = replace(business, competitors=competitors, market=market)
        log(f'keyword research: business={business.brand!r} ({business.site_type}), competitors={competitors}')
        done('keyword research: business profile', begun)
        return {'business': business, 'business_pending': pending, 'warnings': warnings}
