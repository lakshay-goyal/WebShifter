"""CLI for step 5 (on-page + technical SEO proposals): python -m seo_agents.seo_optimization <seo_reports dir> [--site-url URL] [--pages ID|URL ...]

The proposals are written to <reports dir>/onpage/; nothing in the repository is edited (`seo-agents fix` applies
approved changes on a new branch).

The workflow runs inside one observed run (agent_observability), so this single-stage run also writes an agent run
folder (and a Langfuse trace when Langfuse is configured).
"""

import argparse

from seo_agents.utils.env_config import drop_blank_env, load_env_files
from seo_agents.shared.errors.error_reporting import exit_on_error
from seo_agents.shared.errors.exceptions import ConfigurationError
from seo_agents.shared.workflow_support.step_logger import log
from seo_agents.shared.precondition_verifiers.environment_verifier import EnvironmentVerifier

MODEL_SETTINGS = ('OPENROUTER_SMALL_MODEL', 'OPENROUTER_MID_MODEL', 'OPENROUTER_MODEL', 'SEO_ONPAGE_TIER')
RUN_NAME = 'seo_optimization cli'
MISSING_MODEL_KEY_FOR_CONTENT_WRITER_MESSAGE = 'OPENROUTER_API_KEY is not set (.env); the content writer needs a model.'


def parse_args(argv=None):
    parser = argparse.ArgumentParser(prog='python -m seo_agents.seo_optimization')
    parser.add_argument('reports_dir', help='seo_reports/ folder (or its site_model/ folder)')
    parser.add_argument('--out', help='output folder (default: <seo_reports>/onpage)')
    parser.add_argument('--site-url', help='canonical origin, e.g. https://www.example.com (default: final URL from the JSON)')
    parser.add_argument('--pages', nargs='*', help='limit to these page ids or URLs')
    parser.add_argument('--run-date', help='ISO date used for freshness/dateModified (default: today)')
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    load_env_files()
    drop_blank_env(names=MODEL_SETTINGS)
    with exit_on_error(ConfigurationError):
        from seo_agents.external_service_clients.llm_providers.llm_provider_selection import require_llm_provider
        require_llm_provider(MISSING_MODEL_KEY_FOR_CONTENT_WRITER_MESSAGE)

    from seo_agents.agent_observability.agent_run_observability import AgentRunObservability
    from seo_agents.seo_optimization.seo_optimization_workflow import SeoOptimizationWorkflow
    run_attributes = {'reports_dir': str(args.reports_dir), 'site_url': args.site_url}
    with AgentRunObservability().observed_run(RUN_NAME, phase='cli', attributes=run_attributes):
        state = SeoOptimizationWorkflow().run(args.reports_dir, out_dir=args.out, site_url=args.site_url,
                                              run_date=args.run_date, only_pages=args.pages)
    written = state.get('written') or {}
    log('onpage output: ' + str(written.get('out_dir')))


if __name__ == '__main__':
    main()
