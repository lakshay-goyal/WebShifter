"""EvaluationSettings: every setting that controls the evaluations, read in one place (values in utils/config.py; an
environment variable of the same name overrides each).

Switches
    SEO_EVALS                     '0' skips the evaluation step of the pipeline (default on)
    SEO_EVAL_LLM_JUDGE            '0' skips the LLM-judge evaluators and the improvement advisor (default on; they are
                                  also skipped, with the reason in the report, when OPENROUTER_API_KEY is not set)
    SEO_EVAL_ONLY                 comma-separated evaluator names: run only these (default: all)
    SEO_EVAL_MODE                 local | github (default: github when GITHUB_ACTIONS=true, else local). Local mode
                                  leaves out pipeline_step_order, workflow_node_completion and
                                  tool_registry_conformance: the host agent owns the tool loop and --skip changes the
                                  node order
    SEO_EVAL_OPTIONAL_JUDGES      '1' adds the keyword, article and off-page judges (default off)
    SEO_EVAL_KEEP_REPORTS         '1' copies seo_reports/ into the run folder so the run can be re-evaluated after the
                                  sandbox container is gone (default off: the reports can be large)

LLM judge
    SEO_EVAL_JUDGE_TIER           model tier of the judge: small | haiku | mid (default mid; use a model at least as
                                  strong as the one being judged)
    SEO_EVAL_JUDGE_PROVIDER       provider of the judge: openrouter | claude_cli | codex_cli (default: one whose model
                                  differs from the answering model; see llm_judge.judge_separation_reason)
    SEO_EVAL_JUDGE_MODEL          model of the judge on that provider (default: the provider's tier model)
    SEO_EVAL_JUDGE_SAMPLE_SIZE    items (keywords, proposals, drafts, model calls) each judge evaluator samples (default 5)
    SEO_EVAL_JUDGE_PASS_SCORE     lowest 1-5 judge score that counts as passed (default 4)
    SEO_EVAL_JUDGE_EVIDENCE_CHARS longest evidence text sent to the judge per evaluation (default 24000)

Budgets (a deterministic evaluator fails when the run goes over)
    SEO_EVAL_MAX_RUN_SECONDS         whole run (default 3600)
    SEO_EVAL_MAX_STEP_SECONDS        one pipeline step (default 1800)
    SEO_EVAL_MAX_COST_USD            model cost of the run (default 2.0)
    SEO_EVAL_MAX_MODEL_CALLS         model calls of the run (default 400)
    SEO_EVAL_MAX_TOOL_ERROR_RATE     failed tool calls / tool calls (default 0.10)
    SEO_EVAL_MAX_MODEL_ERROR_RATE    failed model calls / model calls (default 0.10)
    SEO_EVAL_MAX_REJECTION_RATE      rejected model answers / model calls (default 0.30)
    SEO_EVAL_MAX_REPEATED_TOOL_CALLS identical tool calls (same tool, method and input) inside one workflow node
                                     before it counts as a loop (default 5)

A value that cannot be parsed falls back to its default: a typo in a budget must not stop the evaluation.
"""

from dataclasses import dataclass
import os

from seo_agents.utils import config
from seo_agents.utils.config import setting_default, setting_flag, setting_text

JUDGE_TIERS = ('small', 'haiku', 'mid')
EVALUATION_MODES = ('local', 'github')
MODE_LOCAL, MODE_GITHUB = EVALUATION_MODES


def evaluation_mode(environment=None):
    """SEO_EVAL_MODE when it names a mode, else 'github' under GitHub Actions, else 'local'."""
    env = os.environ if environment is None else environment
    value = (setting_text('SEO_EVAL_MODE', environment=env, empty_means_default=True) or '').strip().lower()
    if value in EVALUATION_MODES:
        return value
    return MODE_GITHUB if (env.get('GITHUB_ACTIONS') or '').strip().lower() == 'true' else MODE_LOCAL


def number(environment, name, *, minimum=0.0, cast=float):
    """cast(setting `name`) when it parses and is >= minimum, else the configured value (utils/config.py)."""
    default = setting_default(name)
    try:
        value = cast(setting_text(name, environment=environment))
    except (TypeError, ValueError):
        return default
    return value if value >= minimum else default


@dataclass(frozen=True)
class EvaluationSettings:
    enabled: bool = config.SEO_EVALS
    llm_judge_enabled: bool = config.SEO_EVAL_LLM_JUDGE
    only_evaluators: tuple = ()
    mode: str = MODE_LOCAL
    optional_judges_enabled: bool = config.SEO_EVAL_OPTIONAL_JUDGES
    keep_reports: bool = config.SEO_EVAL_KEEP_REPORTS
    judge_tier: str = config.SEO_EVAL_JUDGE_TIER
    judge_provider: str | None = config.SEO_EVAL_JUDGE_PROVIDER
    judge_model: str | None = config.SEO_EVAL_JUDGE_MODEL
    judge_sample_size: int = config.SEO_EVAL_JUDGE_SAMPLE_SIZE
    judge_pass_score: int = config.SEO_EVAL_JUDGE_PASS_SCORE
    judge_evidence_chars: int = config.SEO_EVAL_JUDGE_EVIDENCE_CHARS
    max_run_seconds: float = config.SEO_EVAL_MAX_RUN_SECONDS
    max_step_seconds: float = config.SEO_EVAL_MAX_STEP_SECONDS
    max_cost_usd: float = config.SEO_EVAL_MAX_COST_USD
    max_model_calls: int = config.SEO_EVAL_MAX_MODEL_CALLS
    max_tool_error_rate: float = config.SEO_EVAL_MAX_TOOL_ERROR_RATE
    max_model_error_rate: float = config.SEO_EVAL_MAX_MODEL_ERROR_RATE
    max_rejection_rate: float = config.SEO_EVAL_MAX_REJECTION_RATE
    max_repeated_tool_calls: int = config.SEO_EVAL_MAX_REPEATED_TOOL_CALLS

    @classmethod
    def from_environment(cls, environment=None):
        env = environment
        tier = (setting_text('SEO_EVAL_JUDGE_TIER', environment=env, empty_means_default=True)).strip().lower()
        only = tuple(name.strip() for name in (setting_text('SEO_EVAL_ONLY', environment=env) or '').split(',')
                     if name.strip())
        return cls(
            enabled=setting_flag('SEO_EVALS', environment=env),
            llm_judge_enabled=setting_flag('SEO_EVAL_LLM_JUDGE', environment=env),
            only_evaluators=only,
            mode=evaluation_mode(env),
            optional_judges_enabled=setting_flag('SEO_EVAL_OPTIONAL_JUDGES', environment=env),
            keep_reports=setting_flag('SEO_EVAL_KEEP_REPORTS', environment=env),
            judge_tier=tier if tier in JUDGE_TIERS else config.SEO_EVAL_JUDGE_TIER,
            judge_provider=setting_text('SEO_EVAL_JUDGE_PROVIDER', environment=env, empty_means_default=True),
            judge_model=setting_text('SEO_EVAL_JUDGE_MODEL', environment=env, empty_means_default=True),
            judge_sample_size=number(env, 'SEO_EVAL_JUDGE_SAMPLE_SIZE', minimum=1, cast=int),
            judge_pass_score=min(5, number(env, 'SEO_EVAL_JUDGE_PASS_SCORE', minimum=1, cast=int)),
            judge_evidence_chars=number(env, 'SEO_EVAL_JUDGE_EVIDENCE_CHARS', minimum=1000, cast=int),
            max_run_seconds=number(env, 'SEO_EVAL_MAX_RUN_SECONDS', minimum=1),
            max_step_seconds=number(env, 'SEO_EVAL_MAX_STEP_SECONDS', minimum=1),
            max_cost_usd=number(env, 'SEO_EVAL_MAX_COST_USD'),
            max_model_calls=number(env, 'SEO_EVAL_MAX_MODEL_CALLS', minimum=1, cast=int),
            max_tool_error_rate=number(env, 'SEO_EVAL_MAX_TOOL_ERROR_RATE'),
            max_model_error_rate=number(env, 'SEO_EVAL_MAX_MODEL_ERROR_RATE'),
            max_rejection_rate=number(env, 'SEO_EVAL_MAX_REJECTION_RATE'),
            max_repeated_tool_calls=number(env, 'SEO_EVAL_MAX_REPEATED_TOOL_CALLS', minimum=1, cast=int))
