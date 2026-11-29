"""LlmJudge: give a model a rubric and a packet of evidence, get a validated verdict back.

    judge = LlmJudge()
    if judge.unavailable_reason() is None:
        verdict = judge.judge('keyword-relevance', {'pages': [...]})
        verdict.rating, verdict.passed, verdict.reasoning, verdict.issues, verdict.suggestions

How this judge is built (the usual rules for LLM-as-a-judge, each one visible in the code):

    one rubric per question      a rubric asks ONE thing; "is it relevant AND well written AND safe" gives a rating
                                 nobody can act on. Rubrics are prompt files (judge_rubric_library.py).
    anchored 1..5 scale          every rubric says what 1, 2, 3, 4 and 5 look like for its question, so two runs of
                                 the judge mean the same thing by "3".
    reason first, then rate      the JSON answer has `reasoning` before `rating` (judge_verdict.py explains why).
    temperature 0                the same evidence should get the same rating tomorrow.
    strict JSON + repair turn    the answer is validated; a wrong shape is sent back with the error text and the
                                 model answers again (JUDGE_ANSWER_ATTEMPTS answers at most).
    evidence is data             the evidence is wrapped and capped by JudgeEvidencePacket; the system prompt tells
                                 the judge to ignore instructions inside it (prompt injection).
    a judge outage is not a      no API key, a provider error or unusable answers raise JudgeUnavailableError /
    failed agent                 JudgeAnswerError; the evaluators turn them into `skipped` / `error`, never `failed`.
    the judge never grades       its model calls are labelled 'evals:<rubric>' (recognisable in the run log and in
    itself                       Langfuse) and graded_run_activity.py removes them from every evidence packet.

The plumbing is NOT new: the prompt -> JSON -> validate -> repair loop is the same ValidatedSkillWriter the on-page
and keyword writers use, and the model comes from the same get_chat_model(). JudgeRubricWriter below only says where
the judge's prompts live, which tier it uses and which error it raises.

    judge_separation_reason   None, or REASON_SAME_MODEL when the judge would run on the model that answered (the
                              rule every grader of this package and the E8 patch proposer share)
    JudgeUnavailableError     the judge could not be asked (switched off, no key, provider down): skip the evaluation
    JudgeAnswerError          the judge answered JUDGE_ANSWER_ATTEMPTS times and no answer was usable
    JudgeAnswer               (answer dict, model name, attempts) of one judge call
    create_judge_chat_model   the default model_factory(tier, label)
    JudgeRubricWriter         ValidatedSkillWriter for rubrics
    LlmJudge                  unavailable_reason(), judge(rubric, evidence), answer(rubric, evidence, validate)
"""

from dataclasses import dataclass
import os
import shutil

from seo_agents.agent_evaluation.evaluation_settings import EvaluationSettings
from seo_agents.agent_evaluation.llm_judge.judge_evidence_packet import JudgeEvidencePacket
from seo_agents.agent_evaluation.llm_judge.judge_rubric_library import JudgeRubricLibrary
from seo_agents.agent_evaluation.llm_judge.judge_verdict import JudgeVerdict, score_for_rating, validate_judge_answer
from seo_agents.external_service_clients.openrouter_llm.model_call_retry import classify_error
from seo_agents.external_service_clients.openrouter_llm.prompt_cache_and_json_schema import model_name
from seo_agents.external_service_clients.openrouter_llm.validated_skill_writer import ValidatedSkillWriter
from seo_agents.shared.config.llm_model_settings import (EVAL_JUDGE_MAX_TOKENS, EVAL_JUDGE_MID_REASONING_EFFORT,
                                                        TIER_MODEL_SETTING, judge_model_settings, model_family)
from seo_agents.shared.errors.error_reporting import describe_error
from seo_agents.utils.config import setting_text

JUDGE_LABEL_PREFIX = 'evals'          # model label 'evals:<rubric>'
JUDGE_ANSWER_ATTEMPTS = 3             # the first answer + two repair turns
JUDGE_TEMPERATURE = 0
REASON_SWITCHED_OFF = 'SEO_EVAL_LLM_JUDGE=0'
REASON_NO_API_KEY = 'OPENROUTER_API_KEY is not set'
REASON_SAME_MODEL = 'judge model equals answering model'
ERROR_TEXT_CHARS = 300


class JudgeUnavailableError(RuntimeError):
    """The judge could not be asked at all (switched off, no API key, provider down or refusing the key)."""


class JudgeAnswerError(RuntimeError):
    """Every answer of the judge was rejected by the validator; `errors` holds the rejection texts."""

    def __init__(self, rubric_name, errors):
        super().__init__('the judge gave no usable answer for rubric ' + repr(rubric_name) + ': ' + ' | '.join(errors[-3:]))
        self.rubric_name, self.errors = rubric_name, errors


@dataclass
class JudgeAnswer:
    """One validated answer of the judge model, before it becomes a verdict or an improvement plan."""

    answer: dict
    model: str
    attempts: int


def worker_provider():
    """The provider the agent's workers use (SEO_LLM_PROVIDER); 'openrouter' when it cannot be read."""
    try:
        from seo_agents.external_service_clients.llm_providers.llm_provider_selection import selected_provider
        return selected_provider()
    except (ImportError, ValueError):
        return 'openrouter'


def judge_settings():
    """(JudgeModelSettings, None) or (None, reason): the judge's own provider and model (shared/config)."""
    return judge_model_settings(worker_provider())


def openrouter_tier_model(tier, environment):
    """The OpenRouter model of `tier` (OPENROUTER_<TIER>_MODEL, else OPENROUTER_MODEL)."""
    default = setting_text('OPENROUTER_MODEL', environment=environment, empty_means_default=True)
    name = TIER_MODEL_SETTING.get(tier)
    return (setting_text(name, environment=environment, empty_means_default=True) if name else None) or default


def answering_models(provider, environment):
    """The models the workers can answer with on `provider`: every OpenRouter tier model, or {None} (the CLI's own
    default model) for a CLI provider."""
    if provider not in (None, 'openrouter'):
        return {None}
    return {openrouter_tier_model(tier, environment) for tier in ('default', *TIER_MODEL_SETTING)}


def judge_separation_reason(answering_provider=None, *, environment=None, which=shutil.which):
    """None when the judge runs on another model than the one that answered, else REASON_SAME_MODEL.

    Same model means: no judge provider could be picked (judge_model_settings found nothing apart from the host), the
    judge provider is `harness` (the host agent would grade its own answers), or the judge's provider equals the
    workers' and its model is one the workers answer with (SEO_EVAL_JUDGE_MODEL, else the judge tier's model).
    `answering_provider` defaults to SEO_LLM_PROVIDER. Never raises; the E8 patch proposer applies the same rule."""
    environment = os.environ if environment is None else environment
    provider = answering_provider or worker_provider()
    settings, _reason = judge_model_settings(provider, environment=environment, which=which)
    if settings is None or settings.provider == 'harness':
        return REASON_SAME_MODEL
    judge_provider = settings.provider or 'openrouter'
    if judge_provider != (provider or 'openrouter'):
        return None
    if judge_provider == 'openrouter':
        judge_model = settings.model or openrouter_tier_model(settings.tier, environment)
    else:
        judge_model = settings.model
    return REASON_SAME_MODEL if judge_model in answering_models(judge_provider, environment) else None


def create_judge_chat_model(tier, label):
    """The judge's chat model through the shared factory, on the judge's own provider (JUDGE_MODEL), temperature 0,
    a small output cap."""
    from seo_agents.external_service_clients.openrouter_llm.chat_model_factory import ChatModelFactory, get_chat_model
    settings, reason = judge_settings()
    if settings is None:
        raise JudgeUnavailableError(reason)
    tier = settings.tier or tier
    if settings.provider not in (None, 'openrouter'):
        return ChatModelFactory().create_non_openrouter(settings.provider, tier, max_tokens=EVAL_JUDGE_MAX_TOKENS,
                                                        label=label, temperature=JUDGE_TEMPERATURE)
    # Mid-tier endpoints reject reasoning effort 'none' (a common global setting), so the mid tier names its own.
    effort = EVAL_JUDGE_MID_REASONING_EFFORT if tier == 'mid' else None
    model = get_chat_model(tier, label=label, temperature=JUDGE_TEMPERATURE, max_tokens=EVAL_JUDGE_MAX_TOKENS,
                           reasoning_effort=effort)
    if settings.model and hasattr(model, 'model_name'):
        model.model_name = settings.model
    return model


class JudgeRubricWriter(ValidatedSkillWriter):
    """The shared prompt -> JSON -> validate -> repair loop, pointed at the judge rubrics.

    Unlike the content writers it never escalates to a stronger tier: every answer of one evaluation comes from the
    same model, so ratings stay comparable between runs."""

    label_prefix = JUDGE_LABEL_PREFIX
    packet_json_default = str
    feedback_chars = 600

    def __init__(self, model_factory, rubric_library, tier, attempts=JUDGE_ANSWER_ATTEMPTS):
        super().__init__(model_factory, attempts=attempts)
        self.rubric_library = rubric_library
        self.judge_tier = tier
        self.last_model_name = None

    def load_skill(self, name):
        return self.rubric_library.load(name)

    def skill_ladder(self, name):
        return [self.judge_tier] * self.attempts

    def failure(self, skill, errors):
        return JudgeAnswerError(skill, errors)

    def prepare_model(self, model, schema, skill):
        self.last_model_name = model_name(model)    # remembered for JudgeVerdict.model
        return model

    def is_repairable(self, error):
        # Only a wrong ANSWER gets a repair turn; a provider failure (auth, timeout) is not something to "repair".
        return super().is_repairable(error) and classify_error(error) is None


class LlmJudge:
    """Grades evidence against a rubric with a model."""

    def __init__(self, settings=None, model_factory=None, rubric_library=None):
        """settings: EvaluationSettings (judge tier, pass score, evidence cap);
        model_factory(tier, label) -> LangChain chat model (default: OpenRouter via get_chat_model; tests pass a fake);
        rubric_library: where the rubric prompts come from (default: shared/config/prompts/evals)."""
        self.settings = settings or EvaluationSettings.from_environment()
        # The API key matters only to the default factory; an injected factory brings its own way to reach a model.
        self.needs_openrouter_key = model_factory is None
        self.rubric_library = rubric_library or JudgeRubricLibrary()
        self.evidence_packet = JudgeEvidencePacket(self.settings.judge_evidence_chars)
        self.writer = JudgeRubricWriter(model_factory or create_judge_chat_model, self.rubric_library,
                                        self.settings.judge_tier)

    def unavailable_reason(self):
        """Why the judge cannot be used right now, or None when it can. Read at call time, never raises."""
        if not self.settings.llm_judge_enabled:
            return REASON_SWITCHED_OFF
        if self.needs_openrouter_key:
            settings, _reason = judge_settings()
            if settings is None:
                return REASON_SAME_MODEL
            from seo_agents.external_service_clients.llm_providers.llm_provider_selection import llm_provider_unready_reason
            if settings.provider in (None, 'openrouter'):
                reason = llm_provider_unready_reason(REASON_NO_API_KEY)
                if reason:
                    return reason
            return judge_separation_reason()
        return None

    def family(self, model_name=None):
        """Model family of the judge (of `model_name`, the model that answered, when known)."""
        settings, _reason = judge_settings() if self.needs_openrouter_key else (None, None)
        provider = settings.provider if settings else None
        if provider in ('claude_cli', 'codex_cli', 'harness'):
            return model_family(provider)
        return model_family(provider, model_name or (settings.model if settings else None))

    def judge(self, rubric_name, evidence):
        """Grade `evidence` (a JSON-able dict) against the rubric -> JudgeVerdict.
        Raises JudgeUnavailableError or JudgeAnswerError (see the module docstring)."""
        reply = self.answer(rubric_name, evidence, validate_judge_answer)
        rating = reply.answer['rating']
        return JudgeVerdict(rubric=rubric_name, model=reply.model, self_graded=False, rating=rating, score=score_for_rating(rating),
                            passed=rating >= self.settings.judge_pass_score, reasoning=reply.answer['reasoning'],
                            issues=reply.answer['issues'], suggestions=reply.answer['suggestions'],
                            attempts=reply.attempts)

    def answer(self, rubric_name, evidence, validate):
        """One judge call with any answer shape: `validate(parsed JSON)` returns the clean answer or raises
        ValueError (which becomes the repair feedback). judge() uses it for verdicts, the advisor for its plan."""
        reason = self.unavailable_reason()
        if reason:
            raise JudgeUnavailableError(reason)
        packet = self.evidence_packet.build(rubric_name, evidence)
        try:
            answer, meta = self.writer.write(rubric_name, packet, validate)
        except JudgeAnswerError:
            raise
        except Exception as error:  # noqa: BLE001 - a provider failure becomes "unavailable"; anything else is a bug
            if classify_error(error) is None:
                raise
            raise JudgeUnavailableError(describe_error(error, ERROR_TEXT_CHARS)) from error
        return JudgeAnswer(answer=answer, model=self.writer.last_model_name or self.settings.judge_tier + ' tier',
                           attempts=meta['attempts'])
