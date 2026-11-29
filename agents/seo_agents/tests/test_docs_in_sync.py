"""A14: the documented step list and commands follow the code."""

import re
from pathlib import Path

from seo_agents import main
from seo_agents.seo_pipeline import seo_pipeline_orchestrator
from seo_agents.shared.observability.agent_run_event import PIPELINE_STEP_NAMES

ROOT = Path(__file__).parents[1]


def documented_steps():
    """The step names at the start of the indented step table in the orchestrator docstring, in order."""
    lines = (seo_pipeline_orchestrator.__doc__ or '').splitlines()
    return [match.group(1) for line in lines if (match := re.match(r'^    ([a-z]+)\s{2,}\S', line))]


def test_orchestrator_docstring_lists_the_pipeline_steps_in_order():
    assert documented_steps() == list(PIPELINE_STEP_NAMES)


def test_every_subcommand_is_in_the_readme():
    readme = (ROOT / 'README.md').read_text()
    commands = next(action for action in main.build_parser()._actions if action.dest == 'command').choices
    missing = [name for name in commands if 'seo-agents ' + name not in readme]
    assert missing == []
