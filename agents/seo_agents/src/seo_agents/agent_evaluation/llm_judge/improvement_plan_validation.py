"""validate_improvement_plan: the strict check of the improvement advisor's JSON answer.

The advisor (agent_performance_advisor.py) must answer with exactly this object
(shared/config/prompts/evals/improvement-advisor/SKILL.md):

    {"overall_assessment": "<2-4 sentences: how the agent performed>",
     "strengths": ["<what worked, with the evidence>", ...],
     "weaknesses": ["<what did not, with the evidence>", ...],
     "prioritized_improvements": [{"title": "<short name of the change>",
                                   "why": "<which evaluator result or timeline line shows the problem>",
                                   "how": "<the concrete change: a prompt, a tool, the workflow or a setting>",
                                   "expected_impact": "<what gets better, and how it will show in the evaluations>",
                                   "priority": "high" | "medium" | "low"}, ...],
     "needs_human_review": ["<something only a person can decide or check>", ...],
     "performance_rating": <integer 1..5>}

As with a verdict, the assessment is written BEFORE the rating, and a rating below 5 must come with at least one
improvement (a plan that says "not perfect" and proposes nothing is useless to the owner).

    validate_improvement_plan(answer) -> the clean plan dict, or ValueError saying what to fix (the repair feedback)
    validate_improvement(item, position) -> one clean prioritized_improvements entry

The patch proposer (agent_evaluation/retro, rubric shared/config/prompts/evals/patch-proposer/SKILL.md) answers with
{"target_metric", "rationale", "unified_diff", "expected_delta"}; the diff may only touch ALLOWED_PATCH_GLOBS (paths
relative to agents/seo_agents), and an edit of utils/config.py may only change `NAME = <number>` lines.

    validate_patch_proposal(answer) -> the clean proposal dict, or ValueError (the repair feedback)
"""

import re
from fnmatch import fnmatch

from seo_agents.agent_evaluation.llm_judge.judge_verdict import (RATING_HIGHEST, non_empty_text_from, rating_from,
                                                                 require_reasoning_before_rating, text_list_from)

PRIORITIES = ('high', 'medium', 'low')
IMPROVEMENT_TEXT_FIELDS = ('title', 'why', 'how', 'expected_impact')
IMPROVEMENT_LIMIT = 10          # more than this is a wish list, not a plan
FIELD_CHARS = 800


def validate_improvement(item, position):
    """One prioritized_improvements entry -> {'title', 'why', 'how', 'expected_impact', 'priority'}."""
    name = f'prioritized_improvements[{position}]'
    if not isinstance(item, dict):
        raise ValueError(name + ' must be a JSON object with ' + ', '.join(IMPROVEMENT_TEXT_FIELDS) + ' and priority')
    improvement = {}
    for key in IMPROVEMENT_TEXT_FIELDS:
        value = item.get(key)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f'{name}.{key} must be a non-empty string')
        improvement[key] = value.strip()[:FIELD_CHARS]
    priority = str(item.get('priority') or '').strip().lower()
    if priority not in PRIORITIES:
        raise ValueError(f'{name}.priority must be one of ' + ' | '.join(PRIORITIES) + f', got {item.get("priority")!r}')
    improvement['priority'] = priority
    return improvement


def validate_improvement_plan(answer):
    """The advisor's parsed JSON -> the clean plan (improvements sorted high -> low priority, order kept within one)."""
    if not isinstance(answer, dict):
        raise ValueError('the answer must be one JSON object')
    assessment = non_empty_text_from(answer, 'overall_assessment')
    strengths = text_list_from(answer, 'strengths')
    weaknesses = text_list_from(answer, 'weaknesses')
    needs_human_review = text_list_from(answer, 'needs_human_review')
    raw_improvements = answer.get('prioritized_improvements')
    if not isinstance(raw_improvements, list):
        raise ValueError('"prioritized_improvements" must be a JSON array of objects '
                         '(use [] when there is nothing to change)')
    improvements = [validate_improvement(item, position) for position, item in enumerate(raw_improvements)]
    rating = rating_from(answer, 'performance_rating')
    require_reasoning_before_rating(answer, 'overall_assessment', 'performance_rating')
    if rating < RATING_HIGHEST and not improvements:
        raise ValueError(f'a performance_rating below {RATING_HIGHEST} needs at least one entry in '
                         '"prioritized_improvements" that says what to change')
    improvements.sort(key=lambda improvement: PRIORITIES.index(improvement['priority']))
    return {'overall_assessment': assessment, 'performance_rating': rating, 'strengths': strengths,
            'weaknesses': weaknesses, 'prioritized_improvements': improvements[:IMPROVEMENT_LIMIT],
            'needs_human_review': needs_human_review}


# ---------------------------------------------------------------- patch proposals (seo-agents retro)
PATCH_PROPOSAL_FIELDS = ('target_metric', 'rationale', 'unified_diff', 'expected_delta')
NUMERIC_CONFIG_FILE = 'src/seo_agents/utils/config.py'
ALLOWED_PATCH_GLOBS = (
    'src/seo_agents/shared/config/signal_profiles/**',
    'src/seo_agents/codebase_exploration/source_code_analysis/signal_profiles/**',
    'src/seo_agents/shared/config/prompts/onpage/**',
    'src/seo_agents/shared/config/prompts/gap_workers/**',
    NUMERIC_CONFIG_FILE,                                                               # numeric constants only
    'src/seo_agents/codebase_exploration/source_code_analysis/route_discovery/**',     # platform adapters
    'learnings/lessons.jsonl')
DIFF_TARGET = re.compile(r'^\+\+\+ (?:b/)?(\S+)', flags=re.M)
DIFF_SOURCE = re.compile(r'^--- (?:a/)?(\S+)', flags=re.M)
NUMERIC_CONSTANT_LINE = re.compile(r'^\s*[A-Z][A-Z0-9_]* = -?[\d.]+\s*(?:#.*)?$')


def patch_files(unified_diff):
    """Every path the diff writes or deletes (`+++ b/x`, and `--- a/x` for deletions), in order, once."""
    paths = DIFF_TARGET.findall(unified_diff) + DIFF_SOURCE.findall(unified_diff)
    return list(dict.fromkeys(path for path in paths if path != '/dev/null'))


def file_sections(unified_diff):
    """{path: [the changed lines (+/-, without the marker) of that file]}."""
    sections, current = {}, None
    for line in unified_diff.splitlines():
        if line.startswith('+++ '):
            match = DIFF_TARGET.match(line)
            current = match.group(1) if match else None
            sections.setdefault(current, [])
        elif line.startswith('--- ') or line.startswith('diff --git') or line.startswith('@@'):
            continue
        elif current and line[:1] in '+-':
            sections[current].append(line[1:])
    return sections


def allowed_patch_path(path):
    return '..' not in path.split('/') and not path.startswith('/') and any(
        fnmatch(path, glob) for glob in ALLOWED_PATCH_GLOBS)


def validate_patch_proposal(answer):
    """The proposer's parsed JSON -> {target_metric, rationale, unified_diff, expected_delta}."""
    if not isinstance(answer, dict):
        raise ValueError('the answer must be one JSON object')
    for key in PATCH_PROPOSAL_FIELDS:
        if not str(answer.get(key) or '').strip():
            raise ValueError(key + ' is required')
    diff = str(answer['unified_diff'])
    if not diff.endswith('\n'):
        diff += '\n'
    files = patch_files(diff)
    if not files:
        raise ValueError('unified_diff touches no file (each file needs "--- a/<path>" and "+++ b/<path>" lines)')
    bad = [path for path in files if not allowed_patch_path(path)]
    if bad:
        raise ValueError('files outside the allowlist: ' + ', '.join(bad))
    if NUMERIC_CONFIG_FILE in files:
        changed = [line for line in file_sections(diff).get(NUMERIC_CONFIG_FILE, []) if line.strip()]
        if any(not NUMERIC_CONSTANT_LINE.match(line) for line in changed):
            raise ValueError('utils/config.py edits may only change numeric constants (NAME = <number>)')
    clean = {key: str(answer[key]).strip() for key in PATCH_PROPOSAL_FIELDS}
    clean['unified_diff'] = diff
    return clean
