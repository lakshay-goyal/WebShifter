"""CLI entry points of the learning loop (`seo-agents verdict`, `lessons`, `retro`) and the feedback reconcile that
`seo-agents local` runs first.

main.py may not import agent_evaluation directly (tests/test_import_boundaries.py), so these thin wrappers sit in
seo_pipeline, which composes the stages and the evaluation. Each handler takes the parsed argparse namespace and
returns an exit code (shared/errors/exit_codes.py).
"""

from __future__ import annotations


def run_verdict(args):
    from seo_agents.agent_evaluation.feedback.verdict_command import run_verdict as verdict_main
    return verdict_main(args)


def run_lessons(args):
    from seo_agents.shared.learnings.lessons_command import run_lessons as lessons_main
    return lessons_main(args)


def run_retro(args):
    from seo_agents.agent_evaluation.retro.retro_command import run_retro as retro_main
    return retro_main(args)


def reconcile_before_run(root, out):
    """Infer accepted / edited / reverted for applied changes before a new audit (never raises)."""
    from seo_agents.agent_evaluation.feedback.feedback_store import reconcile_before_run as reconcile
    return reconcile(root, out)
