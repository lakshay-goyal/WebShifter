"""Lessons the engine learned across runs (spec E7).

    lesson_store.py      LessonStore (global learnings/lessons.jsonl + <client>/context/seo/learnings.md), apply_lessons,
                         filter_report (the suppress / allowlist post-step over report.json), prompt_preamble,
                         lessons_from_rejections (three owner rejections -> a client suppress lesson)
    lessons_command.py   `seo-agents lessons list|expire|restore`
"""
