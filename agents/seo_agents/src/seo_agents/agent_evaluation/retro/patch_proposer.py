"""PatchProposer: one judge call (rubric 'patch-proposer') that turns the retro packet into a patch proposal.

It shares the judge's plumbing (LlmJudge.answer: switch, model tier, evidence cap, repair turns) and its separation
rule: when the judge is unavailable (switched off, no key, or the judge would be the answering model itself, e.g.
provider `harness` without SEO_EVAL_JUDGE_PROVIDER), unavailable_reason() says why and no model is called; the
retro then writes the packet and asks for `--proposal FILE`.

    PatchProposer(judge=None).unavailable_reason() -> str | None;  .propose(packet) -> validated proposal dict
"""

from seo_agents.agent_evaluation.llm_judge.improvement_plan_validation import validate_patch_proposal

PATCH_PROPOSER_RUBRIC = 'patch-proposer'
REASON_SAME_MODEL = 'the proposer would be the answering model (provider harness); set SEO_EVAL_JUDGE_PROVIDER'


class PatchProposer:
    def __init__(self, judge=None):
        self._judge = judge

    @property
    def judge(self):
        if self._judge is None:
            from seo_agents.agent_evaluation.llm_judge.llm_judge import LlmJudge
            self._judge = LlmJudge()
        return self._judge

    def unavailable_reason(self):
        try:
            reason = self.judge.unavailable_reason()
        except Exception as error:  # noqa: BLE001 - an unreadable configuration means "no proposer"
            return 'judge configuration unreadable: ' + str(error)[:200]
        if reason:
            return reason
        if self._judge is None or getattr(self._judge, 'needs_openrouter_key', False):
            from seo_agents.agent_evaluation.llm_judge.llm_judge import judge_settings
            settings, _ = judge_settings()
            if settings is not None and settings.provider == 'harness':
                return REASON_SAME_MODEL
        return None

    def propose(self, packet):
        reply = self.judge.answer(PATCH_PROPOSER_RUBRIC, packet, validate_patch_proposal)
        return {**reply.answer, 'proposer': {'model': reply.model, 'rubric': PATCH_PROPOSER_RUBRIC,
                                             'attempts': reply.attempts}}
