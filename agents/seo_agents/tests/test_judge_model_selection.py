"""A13: the judge runs on a model family other than the workers'; a same-family verdict never gates the run."""

from types import SimpleNamespace

from seo_agents.agent_evaluation.evaluation_domain_models import OUTCOME_FAILED, OUTCOME_PASSED, OUTCOME_SKIPPED
from seo_agents.agent_evaluation.llm_judge.judge_verdict import JudgeVerdict
from seo_agents.agent_evaluation.llm_judge_evaluators.base_llm_judge_evaluator import BaseLlmJudgeEvaluator
from seo_agents.shared.config.llm_model_settings import REASON_SELF_GRADING, judge_model_settings, model_family


class StubJudge:
    def __init__(self, model, passed=False):
        self.model, self.passed = model, passed

    def unavailable_reason(self):
        return None

    def family(self, model_name=None):
        return model_family(None, model_name)

    def judge(self, rubric_name, evidence):
        return JudgeVerdict(rubric=rubric_name, model=self.model, rating=4 if self.passed else 1,
                            score=0.8 if self.passed else 0.0, passed=self.passed, reasoning='Graded. More text.')


class ProbeJudgeEvaluator(BaseLlmJudgeEvaluator):
    name = 'probe_judge'
    rubric_name = 'report-usefulness'
    description = 'probe'

    def collect_evidence(self, run):
        return {'items': [1]}


def run_with_worker_models(*models):
    spans = [SimpleNamespace(stage='onpage', attribute=lambda name, default=None, m=m: m if name == 'model' else default)
             for m in models]
    return SimpleNamespace(model_calls=lambda stage=None: spans)


def test_same_family_judge_is_self_graded_and_left_out_of_the_gate():
    evaluator = ProbeJudgeEvaluator(judge=StubJudge('anthropic/claude-sonnet-5.5'))
    result = evaluator.evaluate(run_with_worker_models('anthropic/claude-sonnet-5.5'))
    assert result.outcome == OUTCOME_SKIPPED
    assert result.judge['self_graded'] is True
    assert result.judge['judge_family'] == 'anthropic' and result.judge['worker_families'] == ['anthropic']


def test_other_family_verdict_counts():
    evaluator = ProbeJudgeEvaluator(judge=StubJudge('openai/gpt-5.5'))
    result = evaluator.evaluate(run_with_worker_models('anthropic/claude-sonnet-5.5'))
    assert result.outcome == OUTCOME_FAILED and result.judge['self_graded'] is False
    passing = ProbeJudgeEvaluator(judge=StubJudge('openai/gpt-5.5', passed=True))
    assert passing.evaluate(run_with_worker_models('anthropic/claude-sonnet-5.5')).outcome == OUTCOME_PASSED


def test_harness_worker_without_another_provider_skips_the_judge():
    assert judge_model_settings('harness', environment={}, which=lambda *a, **k: None) == (None, REASON_SELF_GRADING)


def test_harness_worker_picks_the_other_cli_or_openrouter():
    on_path = lambda *a, **k: '/usr/bin/x'
    assert judge_model_settings('harness', environment={'SEO_HOST_AGENT': 'claude'}, which=on_path)[0].provider \
        == 'codex_cli'
    assert judge_model_settings('harness', environment={'SEO_HOST_AGENT': 'codex'}, which=on_path)[0].provider \
        == 'claude_cli'
    assert judge_model_settings('harness', environment={'OPENROUTER_API_KEY': 'k'},
                                which=lambda *a, **k: None)[0].provider == 'openrouter'


def test_explicit_judge_provider_and_model_win():
    settings, reason = judge_model_settings('openrouter', environment={'SEO_EVAL_JUDGE_PROVIDER': 'codex_cli',
                                                                       'SEO_EVAL_JUDGE_MODEL': 'gpt-5.5'})
    assert reason is None and (settings.provider, settings.model) == ('codex_cli', 'gpt-5.5')


def test_model_families():
    assert model_family('claude_cli') == model_family(None, 'anthropic/claude-haiku-4.5') == 'anthropic'
    assert model_family('codex_cli') == model_family(None, 'openai/gpt-5.5') == 'openai'
    assert model_family(None, None) is None
