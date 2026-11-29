"""Prompts that are assembled in code (the long skill texts are the SKILL.md files next to this module).

Gap workers (codebase_exploration/llm_gap_resolution/):
    gap_worker_retry_feedback()        appended to the packet after a validator rejection
Validated skill writers (external_service_clients/openrouter_llm/validated_skill_writer.py, used by the on-page
ContentWriter and the keyword KeywordSkillWriter):
    validator_rejection_retry_feedback()  user turn after a validator rejection
"""

# ---------------------------------------------------------------- gap workers
def gap_worker_retry_feedback(feedback):
    return '\n\nYour previous answer was rejected by the validator: ' + feedback + '\nReturn a corrected JSON object only.'


# ---------------------------------------------------------------- validated skill writers (on-page + keyword)
def validator_rejection_retry_feedback(feedback):
    return 'Your answer was rejected by the validator: ' + feedback + '\nReturn the corrected JSON object only.'
