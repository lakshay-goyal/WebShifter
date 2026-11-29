"""Evaluators that ask a model (the LLM judge) to grade evidence from the run against a rubric.

LLM_JUDGE_EVALUATOR_CLASSES lists every evaluator class of this package in run order; EvaluatorFactory reads it and
builds each one with `judge=<the shared LlmJudge>`. Only two judges run by default (onpage_proposal_quality_judge and
model_output_faithfulness_judge, both behind SEO_EVAL_LLM_JUDGE); the keyword, article and off-page judges are
`optional` and run only with SEO_EVAL_OPTIONAL_JUDGES=1. A judge never grades the answering model: see
llm_judge.judge_separation_reason().

    evaluator name (class)                                        rubric                       looks at
    ------------------------------------------------------------  ---------------------------  ----------------------
    model_output_faithfulness_judge (ModelOutputFaithfulnessJudge)  model-output-faithfulness  prompt vs completion samples
    keyword_relevance_judge (KeywordRelevanceJudge)               keyword-relevance            seo_reports/keywords/
    onpage_proposal_quality_judge (OnpageProposalQualityJudge)    onpage-proposal-quality      seo_reports/onpage/pages/
    article_quality_judge (ArticleQualityJudge)                   article-quality              seo_reports/onpage/articles/
    offpage_outreach_quality_judge (OffpageOutreachQualityJudge)  offpage-outreach-quality     seo_reports/offpage/outreach/

Supporting modules: base_llm_judge_evaluator.py (the template every class above fills in), evidence_sampling.py
(deterministic sampling and shortening).
The judge itself, its rubric loader and the improvement advisor are in agent_evaluation/llm_judge/; the rubric texts
are in shared/config/prompts/evals/.
"""

from seo_agents.agent_evaluation.llm_judge_evaluators.article_quality_judge import ArticleQualityJudge
from seo_agents.agent_evaluation.llm_judge_evaluators.keyword_relevance_judge import KeywordRelevanceJudge
from seo_agents.agent_evaluation.llm_judge_evaluators.model_output_faithfulness_judge import ModelOutputFaithfulnessJudge
from seo_agents.agent_evaluation.llm_judge_evaluators.offpage_outreach_quality_judge import OffpageOutreachQualityJudge
from seo_agents.agent_evaluation.llm_judge_evaluators.onpage_proposal_quality_judge import OnpageProposalQualityJudge

LLM_JUDGE_EVALUATOR_CLASSES = (
    ModelOutputFaithfulnessJudge,
    KeywordRelevanceJudge,
    OnpageProposalQualityJudge,
    ArticleQualityJudge,
    OffpageOutreachQualityJudge,
)
